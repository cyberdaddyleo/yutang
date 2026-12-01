const SEASONS=['spring','summer','autumn','winter'],WEATHER=['sunny','cloudy','rainy','snowy','stormy','foggy'];
/** The tank is always in daylight; it follows only the app's season and weather. Nothing here changes other themes. */
export function resolveTankEnvironment(settings={},app={},options={}){
 const night=false;                                   // always daytime, whatever the clock says
 const season=SEASONS.includes(app.season)?app.season:'spring';
 return {night,season,weather:WEATHER.includes(options.weather)?options.weather:'sunny'};
}
