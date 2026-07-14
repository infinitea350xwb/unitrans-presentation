// Stands in for a live UmoIQ predictions call while Unitrans buses aren't
// running. Returns the same bundle shape umoiqFetch would (an array of
// {route, stop, values: [...]}), so notificationCycle.js doesn't need to
// know it's fake — swap the import in notificationCycle.js back to
// umoiq.js's umoiqFetch once live buses resume.
async function fetchMockPredictions({ routeId, stopId, directionId }) {
  const minutes = Math.floor(Math.random() * 30); // 0-29 minutes out
  const busIsRunning = Math.random() > 0.15; // ~15% of ticks: no bus predicted

  if (!busIsRunning) return [];

  return [
    {
      route: { id: routeId },
      stop: { id: stopId },
      values: [{ minutes, direction: { id: directionId } }],
    },
  ];
}

module.exports = { fetchMockPredictions };
