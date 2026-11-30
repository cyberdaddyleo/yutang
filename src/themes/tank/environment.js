const SEASONS=['spring','summer','autumn','winter'],WEATHER=['sunny','cloudy','rainy','snowy','stormy','foggy'];
/** The tank simply follows the app's season, weather and day. Nothing here changes other themes. */
export function resolveTankEnvironment(settings={},app={},options={}){
 const night=!!app.night;
 const season=SEASONS.includes(app.season)?app.season:'spring';
 return {night,season,weather:WEATHER.includes(options.weather)?options.weather:'sunny'};
}
