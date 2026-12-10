import React, { useState } from 'react';
import {
  Box,
  Typography,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Rating,
  TextField,
  Button,
  Chip,
  IconButton,
  Tooltip,
  CircularProgress,
  Snackbar,
  Alert
} from '@mui/material';
import EditIcon from '@mui/icons-material/Edit';
import { MAX_REVIEW_LENGTH } from '../config';

const STATUS_OPTIONS = {
  game: [
    { value: 'playing', label: 'Playing' },
    { value: 'planned', label: 'Planned' },
    { value: 'completed', label: 'Completed' },
    { value: 'dropped', label: 'Dropped' },
  ],
  anime: [
    { value: 'watching', label: 'Watching' },
    { value: 'planned', label: 'Planned' },
    { value: 'completed', label: 'Completed' },
    { value: 'dropped', label: 'Dropped' },
    { value: 're-watching', label: 'Re-Watching' },
    { value: 'paused', label: 'Paused' },
  ],
  movie: [
    { value: 'watched', label: 'Watched' },
    { value: 'planned', label: 'Planned' },
  ],
};

const boxStyles = {
  my: 4,
  p: 3,
  borderRadius: 2,
  bgcolor: 'background.paper',
  border: '1px solid rgba(218, 165, 32, 0.3)',
  boxShadow: '0 4px 6px rgba(0,0,0,0.1)',
};

// The user's saved rating and review, with a pencil to change it
const SavedReview = ({ entry, statusOptions, onEdit }) => {
  const statusLabel = statusOptions.find((opt) => opt.value === entry.status)?.label || entry.status;

  return (
    <>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: entry.rating > 0 || entry.review ? 2 : 0 }}>
        <Typography variant="h6" component="h2">
          {entry.review ? 'Your review' : entry.rating > 0 ? 'Your rating' : 'In your collection'}
        </Typography>
        {statusLabel && (
          <Chip
            label={statusLabel}
            size="small"
            variant="outlined"
            sx={{ color: 'goldenrod', borderColor: 'rgba(218, 165, 32, 0.5)', textTransform: 'capitalize' }}
          />
        )}
        <Tooltip title="Edit" arrow>
          <IconButton
            aria-label="Edit your review"
            onClick={onEdit}
            sx={{ ml: 'auto', color: 'goldenrod', '&:hover': { backgroundColor: 'rgba(218, 165, 32, 0.1)' } }}
          >
            <EditIcon />
          </IconButton>
        </Tooltip>
      </Box>

      {entry.rating > 0 && (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: entry.review ? 2 : 0 }}>
          <Rating value={entry.rating} precision={0.5} size="large" readOnly />
          <Typography sx={{ color: 'text.secondary' }}>{entry.rating} / 5</Typography>
        </Box>
      )}

      {entry.review && (
        <Box
          component="blockquote"
          sx={{ m: 0, pl: 2, py: 0.5, borderLeft: '3px solid goldenrod' }}
        >
          <Typography sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', lineHeight: 1.7 }}>
            {entry.review}
          </Typography>
        </Box>
      )}
    </>
  );
};

const ReviewBox = ({
  contentType = 'game',
  status, setStatus,
  rating, setRating,
  review = '', setReview,
  loading = false,
  onSubmit,
  error = '',
  success = false,
  setError,
  setSuccess,
  showRating = true,
  savedEntry = null,    // what's saved now, or null
  loadingEntry = false, // still finding out
  onCancel,             // discards unsaved changes
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const statusOptions = STATUS_OPTIONS[contentType] || STATUS_OPTIONS['game'];

  const handleSubmit = async () => {
    if (await onSubmit()) setIsEditing(false);
  };

  const handleCancel = () => {
    onCancel?.();
    setIsEditing(false);
  };

  const form = (
    <>
      <Typography variant="h6" gutterBottom sx={{ mb: 2 }}>
        Update your {contentType} status:
      </Typography>
      <FormControl fullWidth sx={{ mb: 2 }}>
        <InputLabel id="status-label">{contentType.charAt(0).toUpperCase() + contentType.slice(1)} Status</InputLabel>
        <Select
          labelId="status-label"
          id="status"
          name="status"
          value={status}
          label={`${contentType.charAt(0).toUpperCase() + contentType.slice(1)} Status`}
          onChange={(e) => setStatus(e.target.value)}
        >
          {statusOptions.map(opt => (
            <MenuItem key={opt.value} value={opt.value}>{opt.label}</MenuItem>
          ))}
        </Select>
      </FormControl>
      {showRating && status !== 'planned' && (
        <>
          <Typography variant="h6" gutterBottom>
            Rate this {contentType}:
          </Typography>
          <Rating
            value={rating}
            onChange={(event, newValue) => setRating(newValue)}
            precision={0.5}
            size="large"
            sx={{ mb: 3 }}
          />
          <TextField
            label="Your review (optional)"
            placeholder="Why did you give it this rating?"
            value={review}
            onChange={(e) => setReview(e.target.value)}
            multiline
            minRows={3}
            maxRows={10}
            fullWidth
            inputProps={{ maxLength: MAX_REVIEW_LENGTH }}
            helperText={`${review.length}/${MAX_REVIEW_LENGTH}`}
            sx={{ mb: 3 }}
          />
        </>
      )}
      <Button
        variant="contained"
        color="primary"
        size="large"
        onClick={handleSubmit}
        disabled={loading}
        fullWidth
      >
        {loading ? <CircularProgress size={24} /> : savedEntry ? 'Save Changes' : 'Submit'}
      </Button>
      {savedEntry && (
        <Button fullWidth onClick={handleCancel} disabled={loading} sx={{ mt: 1, color: 'text.secondary' }}>
          Cancel
        </Button>
      )}
    </>
  );

  let content = form;
  if (savedEntry && !isEditing) {
    content = <SavedReview entry={savedEntry} statusOptions={statusOptions} onEdit={() => setIsEditing(true)} />;
  } else if (loadingEntry && !isEditing) {
    content = <Box sx={{ textAlign: 'center' }}><CircularProgress size={28} /></Box>;
  }

  return (
    <Box sx={boxStyles}>
      {content}
      <Snackbar
        open={!!error}
        autoHideDuration={6000}
        onClose={() => setError && setError('')}
      >
        <Alert severity="error" onClose={() => setError && setError('')}>
          {error}
        </Alert>
      </Snackbar>
      <Snackbar
        open={!!success}
        autoHideDuration={6000}
        onClose={() => setSuccess && setSuccess(false)}
      >
        <Alert severity="success" onClose={() => setSuccess && setSuccess(false)}>
          Saved!
        </Alert>
      </Snackbar>
    </Box>
  );
};

export default ReviewBox;
