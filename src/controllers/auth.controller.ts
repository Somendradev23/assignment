import { Request, Response } from 'express';
import * as authService from '../services/auth.service';

export async function register(req: Request, res: Response): Promise<void> {
  const { email, password, name, role } = req.body;
  const result = await authService.register({ email, password, name, role });
  res.status(201).json(result);
}

export async function login(req: Request, res: Response): Promise<void> {
  const { email, password } = req.body;
  const result = await authService.login({ email, password });
  res.status(200).json(result);
}

export async function me(req: Request, res: Response): Promise<void> {
  res.status(200).json({ user: req.user });
}
