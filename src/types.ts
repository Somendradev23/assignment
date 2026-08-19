export type RoleName = 'CUSTOMER' | 'PROVIDER' | 'ADMIN';

export type BookingStatus =
  | 'PENDING'
  | 'ACCEPTED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'CANCELLED';

export interface AuthUser {
  id: number;
  email: string;
  role: RoleName;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export interface BookingRow {
  id: number;
  customer_id: number;
  provider_id: number | null;
  service_area_id: number;
  service_type: string;
  scheduled_at: Date | string;
  address: string;
  status: BookingStatus;
  created_at: Date | string;
  accepted_at: Date | string | null;
  updated_at: Date | string;
}
