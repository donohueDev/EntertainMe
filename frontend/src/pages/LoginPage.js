import React, { useState, useRef, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useUser } from '../context/userContext';
import axiosInstance from '../utils/axiosConfig';
import TurnstileComponent from '../components/Recaptcha';
import Visibility from '@mui/icons-material/Visibility';
import VisibilityOff from '@mui/icons-material/VisibilityOff';
import GoogleOAuthButton from '../components/GoogleOAuthButton';
import {
  Container,
  Box,
  TextField,
  Button,
  Typography,
  Paper,
  Alert,
  CircularProgress, 
  IconButton,
  InputAdornment
} from '@mui/material';

// One message for every failed login, so it never reveals whether the account
// exists. The exception is an unverified email, which the user has to act on.
const LOGIN_FAILED_MESSAGE = 'Login failed. Please check your details and try again.';

const LoginPage = () => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [verificationEmail, setVerificationEmail] = useState(null); // set when login needs a verified email
  const [captchaKey, setCaptchaKey] = useState(0);
  const [isResending, setIsResending] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const { login } = useUser();
  const recaptchaRef = useRef(null);

  // Add this useEffect to handle Google OAuth token
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const token = params.get('token');
    
    console.log('Checking for Google OAuth token:', token);
    
    if (token) {
      try {
        console.log('Processing Google OAuth token...');
        // Use the login function from userContext
        login(token, {
          // The token already contains all the user info we need
          // The login function will decode it
        });
        
        // Get user info from token for navigation
        const userInfo = JSON.parse(atob(token.split('.')[1]));
        console.log('Google OAuth user info:', userInfo);
        
        // Check if we have all required user info
        if (!userInfo.userId || !userInfo.username) {
          console.error('Missing required user info in token:', userInfo);
          setErrorMessage('Invalid user information received. Please try again.');
          return;
        }
        
        console.log('Navigating to dashboard...');
        // Navigate to dashboard
        navigate(`/user/${userInfo.username}/dashboard`, { replace: true });
      } catch (error) {
        console.error('Error processing Google OAuth token:', error);
        setErrorMessage('Failed to process Google login. Please try again.');
      }
    }
  }, [location, login, navigate]);

  const handleLogin = async (e) => {
    if (e) e.preventDefault();

    if (!username || !password) {
      setErrorMessage('Please fill in all fields');
      return;
    }

    setIsLoading(true);
    setErrorMessage('');
    setVerificationEmail(null);

    try {
      // Await the Turnstile token
      const recaptchaToken = await recaptchaRef.current?.executeAsync();
      if (!recaptchaToken) {
        setErrorMessage('Failed to verify you are human. Please try again.');
        setIsLoading(false);
        return;
      }

      const response = await axiosInstance.post('/api/auth/login', {
        username,
        password,
        recaptchaToken
      });

      if (response.data.token) {
        login(response.data.token, response.data.user);
        setUsername('');
        setPassword('');
        const userInfo = JSON.parse(atob(response.data.token.split('.')[1]));
        navigate(`/user/${userInfo.username}/dashboard`, { replace: true });
      }
    } catch (error) {
      console.error('Login failed:', error);
      
      if (error.response?.status === 403 && error.response.data?.requiresVerification) {
        setErrorMessage('Please verify your email before logging in');
        setVerificationEmail(error.response.data.user?.email || username);
      } else {
        setErrorMessage(LOGIN_FAILED_MESSAGE);
      }

      // Captcha tokens are single-use: remount the widget to get a new one
      setCaptchaKey((key) => key + 1);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Container maxWidth="sm">
      <Box
        sx={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          py: 4
        }}
      >
        <Paper
          elevation={3}
          sx={{
            p: 4,
            width: '100%',
            bgcolor: '#051426',
            borderRadius: 2,
            border: '1px solid rgba(218, 165, 32, 0.3)',
            boxShadow: '0 0 15px rgba(218, 165, 32, 0.1)'
          }}
        >
          <Typography variant="h3" component="h1" gutterBottom align="center" sx={{
            mb: 6,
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
            Welcome Back!
          </Typography>


          <Box
            component="form"
            onSubmit={handleLogin}
            sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}
          >
            <TextField
              fullWidth
              id="username"
              name="username"
              label="Username or Email"
              variant="outlined"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              sx={{
                mb: 2,
                '& .MuiOutlinedInput-root': {
                  '& fieldset': { borderColor: 'rgba(218, 165, 32, 0.5)' },
                  '&:hover fieldset': { borderColor: 'goldenrod' },
                  '&.Mui-focused fieldset': { borderColor: 'goldenrod' },
                },
                '& .MuiInputLabel-root': {
                  color: 'rgba(255, 255, 255, 0.7)',
                  '&.Mui-focused': { color: 'goldenrod' },
                },
                '& .MuiInputBase-input': { color: 'white' },
                '& .MuiFormHelperText-root': { color: 'rgba(255, 255, 255, 0.7)' },
              }}
            />

            <TextField
              fullWidth
              id="password"
              name="password"
              label="Password"
              variant="outlined"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              sx={{
                mb: 0,
                '& .MuiOutlinedInput-root': {
                  '& fieldset': { borderColor: 'rgba(218, 165, 32, 0.5)' },
                  '&:hover fieldset': { borderColor: 'goldenrod' },
                  '&.Mui-focused fieldset': { borderColor: 'goldenrod' },
                },
                '& .MuiInputLabel-root': {
                  color: 'rgba(255, 255, 255, 0.7)',
                  '&.Mui-focused': { color: 'goldenrod' },
                },
                '& .MuiInputBase-input': { color: 'white' },
                '& .MuiInputAdornment-root': {
                  color: 'rgba(255, 255, 255, 0.7)'
                }
              }}
              InputProps={{
                endAdornment: (
                  <InputAdornment position="end">
                    <IconButton
                      onClick={() => setShowPassword(!showPassword)}
                      edge="end"
                      sx={{ color: 'rgba(218, 165, 32, 0.7)' }}
                    >
                      {showPassword ? <VisibilityOff /> : <Visibility />}
                    </IconButton>
                  </InputAdornment>
                )
              }}
            />

            {errorMessage && (
              <Alert
                severity="error"
                sx={{
                  mt: 1.5,
                  mb: 1.5,
                  bgcolor: '#051426',
                  border: '1px solid goldenrod',
                  color: 'goldenrod',
                  '.MuiAlert-icon': { display: 'none', color: 'goldenrod' },
                  textAlign: 'center',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, alignItems: 'center', justifyContent: 'center', width: '100%' }}>
                  <Typography sx={{ color: 'goldenrod', textAlign: 'center' }}>{errorMessage}</Typography>

                  {verificationEmail && (
                    <Button
                      variant="contained"
                      size="small"
                      disabled={isResending}
                      onClick={async () => {
                        setIsResending(true);
                        try {
                          const res = await axiosInstance.post('/api/auth/resend-verification', { email: verificationEmail });
                          const sentTo = res.data.email || verificationEmail;
                          navigate('/auth/verify-email-sent', { state: { email: sentTo } });
                        } catch (err) {
                          alert(err.message || 'Failed to resend verification email. Please try again.');
                        } finally {
                          setIsResending(false);
                        }
                      }}
                      sx={{
                        mt: 1,
                        background: 'linear-gradient(90deg, goldenrod, #FFD700)',
                        color: '#051426',
                        fontWeight: 'bold',
                        border: '1px solid goldenrod',
                        boxShadow: '0 0 8px rgba(218, 165, 32, 0.2)',
                        alignSelf: 'center',
                        '&:hover': {
                          background: 'linear-gradient(90deg, #FFD700, goldenrod)',
                          color: '#222',
                          borderColor: '#FFD700',
                          boxShadow: '0 0 12px rgba(218, 165, 32, 0.4)'
                        }
                      }}
                    >
                      {isResending ? (
                        <>
                          <CircularProgress size={18} color="inherit" sx={{ mr: 1 }} />
                          Sending...
                        </>
                      ) : (
                        'Verify Email Now'
                      )}
                    </Button>
                  )}
                </Box>
              </Alert>
            )}

            <Box sx={{ width: '100%', display: 'flex', justifyContent: 'left', mt: 0, mb: -2 }}>
                <TurnstileComponent key={captchaKey} ref={recaptchaRef} />
            </Box>

            <Button
              type="submit"
              variant="contained"
              size="large"
              disabled={isLoading}
              sx={{
                mt: 1,
                mb: -2,
                borderRadius: 2,
                color: '#FFFFFF',
                backgroundColor: '#051426',
                width: '100%',
                alignSelf: 'center',
                fontWeight: 'bold',
                fontSize: '1.1rem',
                letterSpacing: '0.03em',
                border: '2px solid gold',
                boxShadow: '0 0 8px 0 rgba(255, 215, 0, 0.3)',
                transition: 'box-shadow 0.2s, border-color 0.2s',
                '&:hover': {
                  backgroundColor: '#051426',
                  boxShadow: '0 0 16px 4px rgba(255, 215, 0, 0.7)',
                  borderColor: '#FFD700',
                },
                '&:disabled': {
                  backgroundColor: 'rgba(5, 20, 38, 0.7)',
                  color: 'rgba(255, 255, 255, 0.5)'
                }
              }}
            >
              {isLoading ? (
                <CircularProgress size={24} color="inherit" />
              ) : (
                'Login'
              )}
            </Button>
          </Box>

          <Box sx={{ mt: 4, mb: 2, width: '100%', alignSelf: 'center', justifyContent: 'center', display: 'flex' }}>
            <GoogleOAuthButton
              className="glow-gold"
              style={{
                width: '100%',
                alignSelf: 'center',
                fontWeight: 'bold',
                fontSize: '1.1rem',
                borderRadius: 8,
                padding: '10px 0',
              }}
            />
          </Box>

          <Button
            variant="text"
            size="large"
            onClick={() => navigate('/auth/forgot-password')}
            sx={{ 
              mb: 1, 
              width: '100%', 
              alignSelf: 'center', 
              color: 'goldenrod', 
              fontWeight: 'bold',
              '&:hover': {
                backgroundColor: 'rgba(218, 165, 32, 0.1)',
                borderRadius: 1
              }
            }}
          >
            Forgot Password?
          </Button>
          <Button
            variant="text"
            size="large"
            onClick={() => navigate('/auth/register')}
            sx={{ 
              width: '100%', 
              alignSelf: 'center', 
              color: 'goldenrod', 
              fontWeight: 'bold',
              '&:hover': {
                backgroundColor: 'rgba(218, 165, 32, 0.1)',
                borderRadius: 1
              }
            }}
          >
            Don't have an account? Register here
          </Button>
        </Paper>
      </Box>
    </Container>
  );
};

export default LoginPage;