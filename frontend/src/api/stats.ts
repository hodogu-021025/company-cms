import { apiJson } from "./client";

// 관리자 통계 (백엔드 StatisticsService). 날짜는 한국 날짜 "YYYY-MM-DD"
export interface DailyCount {
  date: string;
  count: number;
}

export interface DashboardStats {
  from: string;
  to: string;
  dailyVisitors: DailyCount[];
  dailyInquiries: DailyCount[];
  dailySignups: DailyCount[];
  // 순매출 (결제 - 환불, 원). 환불이 더 많은 날은 음수
  dailyRevenue: DailyCount[];
  summary: {
    todayVisitors: number;
    visitors: number;
    pageViews: number;
    inquiries: number;
    signups: number;
    revenue: number;
    totalUsers: number;
    // 플랜별 구독 중인 계정 수 (LITE / PRO / SUPER)
    subscriptions: Record<string, number>;
  };
  topPages: { path: string; count: number }[];
}

export function fetchDashboardStats(): Promise<DashboardStats> {
  return apiJson<DashboardStats>("/admin/stats/dashboard");
}
