import { Request, Response } from 'express';
import * as serviceAreaService from '../services/serviceArea.service';

export async function create(req: Request, res: Response): Promise<void> {
  const area = await serviceAreaService.createArea(req.body.name);
  res.status(201).json({ serviceArea: area });
}

export async function list(_req: Request, res: Response): Promise<void> {
  const areas = await serviceAreaService.listAreas();
  res.status(200).json({ serviceAreas: areas });
}

export async function assignProvider(req: Request, res: Response): Promise<void> {
  const serviceAreaId = Number(req.params.id);
  const { providerId } = req.body;
  const result = await serviceAreaService.assignProvider(serviceAreaId, providerId);
  res.status(200).json(result);
}
