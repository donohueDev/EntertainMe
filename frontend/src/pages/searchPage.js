import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import API_BASE_URL from '../config';
import { animeSearchSchema, gameSearchSchema, parseApi } from '../utils/apiSchemas';
import {
  Container,
  Box,
  TextField,
  Typography,
  List,
  ListItem,
  ListItemButton,
  ListItemText,
  Paper,
  InputAdornment
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';

// Wait for a pause in typing before searching
const SEARCH_DELAY_MS = 300;

const SearchPage = () => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [searchedText, setSearchedText] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    const text = query.trim();
    if (!text) {
      setResults([]);
      setSearchedText('');
      return undefined;
    }

    // Cancelled when the query changes, so old responses never replace new ones
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      const search = async (type, nameField) => {
        const { data } = await axios.get(`${API_BASE_URL}/api/${type === 'game' ? 'games' : 'anime'}/search`, {
          params: { query: text },
          signal: controller.signal,
        });
        const items = parseApi(type === 'game' ? gameSearchSchema : animeSearchSchema, data);
        return items.map((item, rank) => ({ ...item, type, rank, displayName: item[nameField] }));
      };

      try {
        const [games, anime] = await Promise.all([search('game', 'name'), search('anime', 'title')]);
        if (controller.signal.aborted) return;
        // The API already ranks each list; merge them best-first, alternating on ties
        setResults([...games, ...anime].sort((a, b) => b.relevance - a.relevance || a.rank - b.rank).slice(0, 10));
        setSearchedText(text);
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error('Error fetching search results:', error.message);
      }
    }, SEARCH_DELAY_MS);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const handleItemClick = (item) => {
    if (item.type === 'game') {
      navigate(`/game/${item.id}`, { state: { game: item } });
    } else if (item.type === 'anime') {
      navigate(`/anime/${item.id}`, { state: { anime: item } });
    }
  };

  return (
    <Container maxWidth="md" sx={{ py: 4 }}>
      <Paper elevation={3} sx={{ 
        p: 4, 
        bgcolor: '#051426',
        borderRadius: 2,
        border: '1px solid rgba(218, 165, 32, 0.3)',
        boxShadow: '0 0 15px rgba(218, 165, 32, 0.1)'
      }}>
        <Typography variant="h3" component="h1" gutterBottom align="center" sx={{ 
          mb: 4, 
          color: 'white',
          fontSize: { xs: '2rem', sm: '2.5rem', md: '3rem' },
          fontWeight: 'bold',
          letterSpacing: '0.05em',
          textTransform: 'uppercase',
          background: 'linear-gradient(to bottom, #FFFFFF 0%, goldenrod 100%)',
          backgroundClip: 'text',
          WebkitBackgroundClip: 'text',
          textFillColor: 'transparent',
          WebkitTextFillColor: 'transparent',
          textShadow: '0 0 20px rgba(218, 165, 32, 0.5)',
          position: 'relative',
          '&::after': {
            content: '""',
            position: 'absolute',
            bottom: '-10px',
            left: '50%',
            transform: 'translateX(-50%)',
            width: '60%',
            height: '2px',
            background: 'linear-gradient(90deg, transparent, goldenrod, transparent)'
          }
        }}>
          Discover Content
        </Typography>

        <Box sx={{ mb: 3 }}>
          <TextField
            fullWidth
            variant="outlined"
            placeholder="Search for games, anime, and more..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon sx={{ color: 'goldenrod' }} />
                </InputAdornment>
              ),
            }}
            sx={{
              '& .MuiOutlinedInput-root': {
                '& fieldset': {
                  borderColor: 'rgba(218, 165, 32, 0.5)',
                },
                '&:hover fieldset': {
                  borderColor: 'goldenrod',
                },
                '&.Mui-focused fieldset': {
                  borderColor: 'goldenrod',
                },
              },
              '& .MuiInputBase-input': {
                color: 'white',
              },
              '& .MuiInputBase-input::placeholder': {
                color: 'rgba(255, 255, 255, 0.7)',
                opacity: 1,
              },
            }}
          />
        </Box>

        <List sx={{ 
          mt: 2,
          borderRadius: 1,
          '& .MuiListItem-root': {
            borderBottom: '1px solid rgba(218, 165, 32, 0.2)',
            '&:last-child': {
              borderBottom: 'none'
            }
          }
        }}>
          {results.map((result) => (
            <ListItem key={result.type + '-' + result.id} disablePadding>
              <ListItemButton 
                onClick={() => handleItemClick(result)}
                sx={{
                  borderRadius: 1,
                  '&:hover': {
                    bgcolor: 'rgba(218, 165, 32, 0.08)',
                  }
                }}
              >
                <ListItemText 
                  primary={result.displayName}
                  secondary={result.type.charAt(0).toUpperCase() + result.type.slice(1)}
                  primaryTypographyProps={{
                    sx: { 
                      color: 'white',
                      fontWeight: 'medium'
                    }
                  }}
                  secondaryTypographyProps={{
                    sx: { 
                      color: 'goldenrod',
                      fontSize: '0.8rem'
                    }
                  }}
                />
              </ListItemButton>
            </ListItem>
          ))}
          {query.trim() && searchedText === query.trim() && results.length === 0 && (
            <Typography 
              variant="body1" 
              align="center" 
              sx={{ 
                color: 'rgba(255, 255, 255, 0.7)', 
                mt: 2,
                fontStyle: 'italic'
              }}
            >
              No results found
            </Typography>
          )}
        </List>
      </Paper>
    </Container>
  );
};

export default SearchPage;
