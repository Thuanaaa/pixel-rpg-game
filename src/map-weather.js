export const mapWeather = [
  { label: "Sương & đom đóm", fx: [
    { name: "weather/fog", group: "weatherBack", layer: "front", opacity: 0.44, startAt: 2 },
    { name: "weather/fireflies", group: "weatherFront", layer: "front", opacity: 0.7, startAt: 3 },
  ] },
  { label: "Mưa dông", fx: [
    { name: "weather/storm", group: "weatherBack", opacity: 0.4, startAt: 2 },
    { name: "weather/rain", group: "weatherFront", layer: "front", opacity: 0.72, density: 0.85, startAt: 1 },
  ] },
  { label: "Tuyết & cực quang", fx: [
    { name: "weather/aurora", group: "weatherBack", opacity: 0.68, lift: 30, startAt: 2 },
    { name: "weather/snow", group: "weatherFront", layer: "front", opacity: 0.72, startAt: 2 },
  ] },
];

export function startMapWeather(fx, wave, width, ground) {
  const stops = mapWeather[wave - 1].fx.map(({ name, lift = 0, ...style }) => fx.play(name, width / 2, ground - lift,
    { ...style, screen: true, scale: Math.max(1.5, width / 320), lifetime: Infinity }));
  return () => stops.forEach((stop) => stop());
}