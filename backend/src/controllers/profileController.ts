import { Request, Response } from 'express';
import prisma from '../lib/prisma';
import { createSessionToken } from '../services/session';

export const getProfile = async (req: Request, res: Response) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ message: 'Unauthorized' });
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        username: true,
        email: true,
        display_name: true,
        avatar_url: true,
        bio: true,
        location: true,
        website: true,
        created_at: true,
        last_activity: true,
        preferences: true,
        content_filters: true,
        anime_reviews_count: true,
        game_reviews_count: true,
        total_reviews_count: true,
        watching_anime_count: true,
        completed_anime_count: true,
        planned_anime_count: true,
        dropped_anime_count: true,
        playing_games_count: true,
        completed_games_count: true,
        planned_games_count: true,
        dropped_games_count: true,
      },
    });

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    res.json(user);
  } catch (error) {
    console.error('Error fetching profile:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
};

export const updateProfile = async (req: Request, res: Response) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ message: 'Unauthorized' });
    }

    // Body already validated by profileUpdateSchema
    const updateData = { ...req.body, last_activity: new Date() };

    const updatedUser = await prisma.user.update({
      where: { id: userId },
      data: updateData,
      select: {
        id: true,
        username: true,
        email: true,
        display_name: true,
        avatar_url: true,
        bio: true,
        location: true,
        website: true,
        created_at: true,
        last_activity: true,
        preferences: true,
        content_filters: true,
        token_version: true,
      },
    });

    // Reissue the token with the new name, without extending the session
    const { token_version, ...profile } = updatedUser;
    const token = createSessionToken(updatedUser, req.user!.sessionExpires);

    res.json({
      ...profile,
      token // Include the new token in the response
    });
  } catch (error) {
    if ((error as { code?: string }).code === 'P2002') {
      return res.status(409).json({ message: 'Display name already taken' });
    }
    console.error('Error updating profile:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
};
