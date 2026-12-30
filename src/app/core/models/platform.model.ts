import type { UserRole } from './auth.model';

export interface ApplicationItem {
  id: number;
  app_id: string;
  name: string;
  launch_url?: string | null;
  is_active: boolean;
  is_default: boolean;
}

export interface ApplicationConfigResponse {
  application_id: string;
  config: Record<string, unknown>;
  sha?: string | null;
  operation?: 'created' | 'updated';
  commit_sha?: string | null;
}

export interface ApplicationCreatePayload {
  app_id: string;
  name: string;
  launch_url?: string | null;
  is_active: boolean;
  is_default?: boolean;
}

export interface ApplicationUpdatePayload {
  app_id?: string;
  name?: string;
  launch_url?: string | null;
  is_active?: boolean;
  is_default?: boolean;
}

export interface UserItem {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  is_active: boolean;
  default_application_id?: number | null;
}

export interface UserCreatePayload {
  name: string;
  email: string;
  password: string;
  role: Exclude<UserRole, 'super_admin'>;
  is_active: boolean;
  application_ids?: number[];
  default_application_id?: number | null;
}

export interface UserUpdatePayload {
  name?: string;
  email?: string;
  password?: string;
  role?: Exclude<UserRole, 'super_admin'>;
  is_active?: boolean;
  application_ids?: number[];
  default_application_id?: number | null;
}

export interface HealthResponse {
  status: string;
  message: string;
}

export interface DatabaseHealthResponse {
  status: string;
  database: string;
}

export interface GitHubRepository {
  id: number;
  name: string;
  full_name: string;
  private: boolean;
  visibility?: string;
  description?: string;
  html_url: string;
  default_branch: string;
}

export interface GitHubBranch {
  name: string;
  commit?: string;
  url?: string;
  html_url?: string;
}

export interface GitHubBranchCreatePayload {
  branch_name: string;
  source_branch: string;
}

export interface GitHubConfigFileResponse {
  application: string;
  filename: string;
  branch: string;
  content: Record<string, unknown>;
  sha?: string | null;
}

export interface GitHubConfigWritePayload {
  branch?: string;
  content: Record<string, unknown>;
  message: string;
}

export interface GitHubConfigWriteResponse {
  operation: 'created' | 'updated';
  application: string;
  filename: string;
  branch: string;
  commit_sha?: string | null;
  commit_url?: string | null;
}
