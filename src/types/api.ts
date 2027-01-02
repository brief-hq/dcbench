/**
 * Shared API types used across the application.
 */

export interface ApiError {
  error: string;
  code: string;
  help: string;
  details?: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  nextCursor: string | null;
  hasMore: boolean;
}

/**
 * Notification delivery mode.
 */
export type NotificationDelivery = "daily" | "weekly";

export type UserRole = "admin" | "member" | "viewer";

export type TeamPlan = "free" | "pro" | "enterprise";
