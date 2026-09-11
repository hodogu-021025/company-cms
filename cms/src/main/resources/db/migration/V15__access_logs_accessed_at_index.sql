-- 관리자 대시보드의 일별 방문자 집계(WHERE accessed_at >= ? GROUP BY DATE(accessed_at))가 표 전체를 훑지 않도록.
CREATE INDEX idx_access_logs_accessed_at ON access_logs (accessed_at);
