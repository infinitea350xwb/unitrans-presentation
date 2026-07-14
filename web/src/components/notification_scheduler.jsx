import { useState, useEffect } from "react";
import supabase from "../lib/supabase";
import { getSchedules, deleteSchedule } from "../lib/unitransApi.js";

// Get Supabase access token for authenticated API calls
function getToken() {
  return supabase.auth.getSession().then(({ data: { session } }) => session?.access_token ?? null);
}

export default function NotificationScheduler() {
  const [session, setSession] = useState(null);
  const [schedules, setSchedules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState("");

  useEffect(() => {
    // Get initial session
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      if (session) {
        fetchSchedules();
      } else {
        setLoading(false);
      }
    });

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      if (session) {
        fetchSchedules();
      } else {
        setSchedules([]);
        setLoading(false);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  const fetchSchedules = async () => {
    setApiError("");
    try {
      const data = await getSchedules(getToken);
      setSchedules(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error("Error fetching schedules:", error);
      setApiError(error.message || "Failed to load schedules.");
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (scheduleId) => {
    if (!confirm("Are you sure you want to delete this schedule?")) return;
    setApiError("");
    try {
      await deleteSchedule(scheduleId, getToken);
      fetchSchedules();
    } catch (error) {
      console.error("Error deleting schedule:", error);
      setApiError(error.message || "Failed to delete schedule.");
    }
  };

  if (loading) {
    return <div>Loading schedules...</div>;
  }

  if (!session) {
    return <div>Please log in to view and manage notifications.</div>;
  }

  return (
    <div>
      <h2>Notification Scheduler</h2>
      <p>User: {session.user.email}</p>
      {apiError && <div>Error: {apiError}</div>}

      <h3>Your Schedules</h3>
      {schedules.length === 0 ? (
        <p>No schedules found. Plan a trip from Home and register it to get started.</p>
      ) : (
        <ul>
          {schedules.map((schedule) => (
            <li key={schedule.id} style={{ marginBottom: '10px' }}>
              <strong>{schedule.title}</strong> - Stop: {schedule.origin_stop_id}, Route: {schedule.route_id}, Notify: {schedule.notify_lead_time_min} min
              <button onClick={() => handleDelete(schedule.id)} style={{ marginLeft: '10px' }}>
                Delete
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
