delete from labs_khatt.workspaces where expires_at<=now();
delete from labs_khatt.rate_limits where created_at < now()-interval '1 hour';
