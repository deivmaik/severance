// The light outside the window, as plain data (no three.js, so the light baker can read it in Node).
// All colours are linear light before tone mapping.

const unit = (v) => { const l = Math.hypot(...v); return v.map((n) => n / l); };

/** Towards the sun as the city sees it: behind the building, from the south-east. Lower than the sun in the hall, so that faces get light too. */
export const CITY_SUN = unit([0.42, 0.62, 0.62]);
/** The clouds take it lower and more from the side: from straight behind us they would have no shape. */
export const CLOUD_SUN = unit([0.8, 0.46, 0.3]);
/** What a white wall gives back when the sun meets it squarely, and what the open sky and the clouds below add. */
export const SUNLIGHT = [1.38, 1.09, 0.74];
export const SKYLIGHT = [0.12, 0.19, 0.33];
export const CLOUDLIGHT = [0.25, 0.265, 0.3];

/**
 * What the window gives the room: average light of the finished picture between -74 and 74 degrees, seen from the desk.
 * high: 12 to 60 degrees up. level: from the horizon to 12 degrees. down: the sunlit clouds below. Measured, not chosen.
 * The brightest cloud reaches 1.42.
 */
export const WINDOW_LIGHT = { high: [0.142, 0.244, 0.447], level: [0.365, 0.409, 0.493], down: [0.635, 0.59, 0.566] };
