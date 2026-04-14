export type DashboardStats = {
  stats: {
    videos: number;
    users: number;
    views: number;
    storageBuckets: number;
    storageUsageBytes?: string;
    activeViews?: number;
  };
  recentUploads: Array<{
    id: string;
    title: string;
    createdAt: string;
    owner: { name: string };
  }>;
  recentErrors: Array<{
    id: string;
    type: string;
    lastError: string | null;
  }>;
};
