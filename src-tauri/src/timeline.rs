use serde::Serialize;

#[derive(Clone, Serialize)]
pub struct SessionEvent {
    pub timestamp: i64,
    pub event_type: String,
    pub message: String,
    pub severity: String,
}

pub struct SessionTimeline {
    events: Vec<SessionEvent>,
    max_events: usize,
}

impl SessionTimeline {
    pub fn new() -> Self {
        let mut events = Vec::new();
        let now = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_secs() as i64;
        events.push(SessionEvent {
            timestamp: now,
            event_type: "session_start".into(),
            message: "FluxPanel session started".into(),
            severity: "info".into(),
        });
        SessionTimeline {
            events,
            max_events: 500,
        }
    }

    pub fn push(&mut self, event_type: &str, message: &str, severity: &str) {
        let now = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_secs() as i64;
        self.events.push(SessionEvent {
            timestamp: now,
            event_type: event_type.to_string(),
            message: message.to_string(),
            severity: severity.to_string(),
        });
        if self.events.len() > self.max_events {
            self.events.remove(0);
        }
    }

    pub fn all(&self) -> Vec<SessionEvent> {
        self.events.clone()
    }
}
