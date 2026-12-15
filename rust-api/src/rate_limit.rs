use std::collections::{HashMap, VecDeque};
use std::sync::Mutex;
use std::time::{Duration, Instant};

/// Concurrency-safe in-memory sliding-window rate limiter keyed by arbitrary string (IP or user_id).
pub struct SlidingWindowLimiter {
    max_requests: usize,
    window: Duration,
    buckets: Mutex<HashMap<String, VecDeque<Instant>>>,
}

impl SlidingWindowLimiter {
    pub fn new(max_requests: usize, window: Duration) -> Self {
        Self {
            max_requests,
            window,
            buckets: Mutex::new(HashMap::new()),
        }
    }

    /// Checks whether `key` is allowed to proceed and records the hit if allowed.
    /// Returns `Ok(())` if allowed, or `Err(retry_after_secs)` if rate-limited.
    pub fn check_and_record(&self, key: &str) -> Result<(), u64> {
        self.check_and_record_at(key, Instant::now())
    }

    pub fn check_and_record_at(&self, key: &str, now: Instant) -> Result<(), u64> {
        let mut guard = self.buckets.lock().unwrap_or_else(|e| e.into_inner());

        // Opportunistic cleanup to keep memory bounded under high unique-key churn
        if guard.len() > 10_000 {
            let window = self.window;
            guard.retain(|_, entries| {
                while let Some(&front) = entries.front() {
                    if now.saturating_duration_since(front) >= window {
                        entries.pop_front();
                    } else {
                        break;
                    }
                }
                !entries.is_empty()
            });
        }

        let entries = guard.entry(key.to_string()).or_default();
        while let Some(&front) = entries.front() {
            if now.saturating_duration_since(front) >= self.window {
                entries.pop_front();
            } else {
                break;
            }
        }

        if entries.len() >= self.max_requests {
            let oldest = entries.front().copied().unwrap_or(now);
            let elapsed = now.saturating_duration_since(oldest);
            let remaining = self.window.saturating_sub(elapsed).as_secs().max(1);
            return Err(remaining);
        }

        entries.push_back(now);
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn enforces_limit_and_recovers_after_window() {
        let limiter = SlidingWindowLimiter::new(2, Duration::from_secs(60));
        let start = Instant::now();

        assert!(limiter.check_and_record_at("1.2.3.4", start).is_ok());
        assert!(limiter
            .check_and_record_at("1.2.3.4", start + Duration::from_secs(10))
            .is_ok());

        // Third request within 60s window must fail
        let retry = limiter
            .check_and_record_at("1.2.3.4", start + Duration::from_secs(20))
            .unwrap_err();
        assert!((39..=41).contains(&retry));

        // Different key is unaffected
        assert!(limiter
            .check_and_record_at("5.6.7.8", start + Duration::from_secs(20))
            .is_ok());

        // After original entry expires, key recovers
        assert!(limiter
            .check_and_record_at("1.2.3.4", start + Duration::from_secs(61))
            .is_ok());
    }
}
