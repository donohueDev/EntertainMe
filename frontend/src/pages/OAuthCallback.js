import React, { useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import axios from 'axios';
import { jwtDecode } from 'jwt-decode';
import API_BASE_URL from '../config';
import { OAUTH_NONCE_KEY } from '../components/GoogleOAuthButton';
import { useUser } from '../context/userContext';
import { parseApi, sessionSchema } from '../utils/apiSchemas';
import { Container, Box, CircularProgress, Typography } from '@mui/material';

const OAuthCallback = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { login } = useUser();

  const started = useRef(false); // the code only works once

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    const finishSignIn = async () => {
      try {
        const params = new URLSearchParams(location.hash.slice(1));
        const nonce = sessionStorage.getItem(OAUTH_NONCE_KEY);
        sessionStorage.removeItem(OAUTH_NONCE_KEY);
        if (!nonce || params.get('nonce') !== nonce) {
          throw new Error('Sign-in was not started in this browser');
        }

        const response = await axios.post(`${API_BASE_URL}/api/auth/google/exchange`, { code: params.get('code') });
        const { token } = parseApi(sessionSchema, response.data);
        login(token, {});
        navigate(`/user/${jwtDecode(token).username}/dashboard`, { replace: true });
      } catch (error) {
        console.error('Google sign-in failed:', error.message);
        navigate('/auth/login?error=google', { replace: true });
      }
    };

    finishSignIn();
  }, [location, login, navigate]);

  return (
    <Container maxWidth="sm">
      <Box
        sx={{
          minHeight: '100vh',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 3
        }}
      >
        <CircularProgress size={60} sx={{ color: 'goldenrod' }} />
        <Typography variant="h6" sx={{ color: 'white' }}>
          Completing your login...
        </Typography>
      </Box>
    </Container>
  );
};

export default OAuthCallback; 