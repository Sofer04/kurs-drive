package ru.kurs.drive;
import android.app.*;
import android.content.*;
import android.location.*;
import android.media.*;
import android.media.session.*;
import android.net.Uri;
import android.os.*;
import android.provider.Settings;
import android.service.notification.NotificationListenerService;
import android.speech.tts.TextToSpeech;
import android.view.*;
import android.webkit.*;
import android.widget.Toast;
import java.io.*;
import java.net.*;
import java.util.*;
import org.json.JSONObject;
import com.yandex.mapkit.MapKitFactory;
import com.yandex.mapkit.mapview.MapView;
import com.yandex.mapkit.map.CameraPosition;
import com.yandex.mapkit.geometry.Point;
import com.yandex.mapkit.ScreenPoint;
import com.yandex.mapkit.traffic.TrafficLayer;
import android.widget.FrameLayout;

public class Drive extends Activity implements LocationListener {
 public static class Listener extends NotificationListenerService {}
 static final String MUSIC="ru.yandex.music", HOST="appassets.androidplatform.net";
 WebView web;
 MapView base;
 TrafficLayer traffic;
 Routing routing;
 static boolean initialized;
 SharedPreferences prefs;
 void configureMap(){
  android.widget.EditText input=new android.widget.EditText(this);
  input.setHint("Ключ MapKit SDK");
  input.setInputType(android.text.InputType.TYPE_CLASS_TEXT | android.text.InputType.TYPE_TEXT_VARIATION_PASSWORD);
  input.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO);
  AlertDialog.Builder builder=new AlertDialog.Builder(this).setTitle("Яндекс Карты")
   .setMessage("Введите личный ключ MapKit SDK. Он сохранится на устройстве. После сохранения текущий маршрут закроется.")
   .setView(input).setNegativeButton("Отмена",null).setPositiveButton("Сохранить",null);
  if(prefs.contains("key"))builder.setNeutralButton("Удалить ключ",(dialog,which)->{
   prefs.edit().remove("key").apply();
   recreate();
  });
  AlertDialog dialog=builder.create();
  dialog.show();
  dialog.getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
  dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v->{
   String key=input.getText().toString().trim();
   if(!key.matches("(?i)[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}")){
    input.setError("Проверьте формат ключа");return;
   }
   if(!prefs.edit().putString("key",key).commit()){notice("Не удалось сохранить ключ");return;}
   dialog.dismiss();
   if(initialized){
    new AlertDialog.Builder(this).setMessage("Чтобы применить новый ключ, закройте Курс и запустите снова.")
      .setCancelable(false).setPositiveButton("Закрыть",(d,w)->{
       finishAndRemoveTask();
       android.os.Process.killProcess(android.os.Process.myPid());
      }).show();
   }else recreate();
  });
 }
 boolean useMap=true;
 void camera(double lat,double lon,double zoom,double density){
  if(base==null||base.getWidth()==0)return;
  com.yandex.mapkit.map.Map m=base.getMapWindow().getMap();
  Point center=new Point(lat,lon);
  float z=(float)zoom;
  m.move(new CameraPosition(center,z,0,0));
  double offset=360*64/(256*Math.pow(2,zoom));
  ScreenPoint a=base.getMapWindow().worldToScreen(center);
  ScreenPoint b=base.getMapWindow().worldToScreen(new Point(lat,lon+offset));
  if(a!=null&&b!=null&&b.getX()>a.getX()){
   double ratio=64*density/(b.getX()-a.getX());
   if(ratio>.2&&ratio<5&&Math.abs(ratio-1)>.001)
    m.move(new CameraPosition(center,z+(float)(Math.log(ratio)/Math.log(2)),0,0));
  }
 }
 TextToSpeech tts;
 LocationManager gps;
 boolean tracking,voiceReady;
 void notice(String t){Toast.makeText(this,t,Toast.LENGTH_LONG).show();}
 void open(Intent intent){try{startActivity(intent);}catch(Exception e){notice("Приложение недоступно");}}
 public void onCreate(Bundle b){
  super.onCreate(b);
  getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
  gps=getSystemService(LocationManager.class);
  tts=new TextToSpeech(this,status->{if(status==0)voiceReady=tts.setLanguage(new Locale("ru","RU"))>=0;});
  FrameLayout root=new FrameLayout(this);
  setContentView(root);
  prefs=getSharedPreferences("mapkit",MODE_PRIVATE);
  String key=BuildConfig.MAP_KEY.isEmpty()?prefs.getString("key",""):BuildConfig.MAP_KEY;
  if(!key.isEmpty()){
  if(!initialized){
   MapKitFactory.setApiKey(key);
   MapKitFactory.setLocale("ru_RU");
   MapKitFactory.initialize(getApplicationContext());
   initialized=true;
  }
  base=new MapView(this);
  root.addView(base);
  base.getMapWindow().getMap().getLogo().setAlignment(new com.yandex.mapkit.logo.Alignment(com.yandex.mapkit.logo.HorizontalAlignment.RIGHT,com.yandex.mapkit.logo.VerticalAlignment.BOTTOM));
  traffic=MapKitFactory.getInstance().createTrafficLayer(base.getMapWindow());
  traffic.setTrafficVisible(true);
  }
  web=new WebView(this);
  web.setBackgroundColor(0);
  root.addView(web);
  WebSettings s=web.getSettings();s.setJavaScriptEnabled(true);s.setAllowFileAccess(false);s.setAllowContentAccess(false);s.setDomStorageEnabled(true);
  s.setUserAgentString(s.getUserAgentString()+" KursDrive/0.2");
  web.addJavascriptInterface(new Controls(),"Kurs");
  web.setWebViewClient(new WebViewClient(){
   public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest r){
    if(r.isForMainFrame()&&"https".equals(r.getUrl().getScheme()))open(new Intent(Intent.ACTION_VIEW,r.getUrl()));
    return true;
   }
   public WebResourceResponse shouldInterceptRequest(WebView w,WebResourceRequest r){
    Uri u=r.getUrl();
    if(!HOST.equals(u.getHost())){
     if(!r.isForMainFrame()&&"https".equals(u.getScheme())&&Arrays.asList("tiles.openfreemap.org","tile.openstreetmap.org").contains(u.getHost()))return null;
     return fail();
    }
    try{
     String p=u.getPath();
     if(p.equals("/search"))return remote("https://photon.komoot.io/api/?limit=7&lat=55.75&lon=37.61&q="+Uri.encode(u.getQueryParameter("q")));
     if(p.equals("/route"))return remote("https://router.project-osrm.org/route/v1/driving/"+u.getQueryParameter("a")+";"+u.getQueryParameter("b")+"?alternatives=true&overview=full&steps=true&geometries=geojson");
     if(p.equals("/lights"))return remote("https://maps.mail.ru/osm/tools/overpass/api/interpreter?data="+Uri.encode("[out:json][timeout:15];node[highway=traffic_signals]("+u.getQueryParameter("box")+");out skel;"));
     if(!p.equals("/index.html")&&!p.matches("/assets/[a-zA-Z0-9._-]+"))return fail();
     String mime=p.endsWith(".js")?"application/javascript":p.endsWith(".css")?"text/css":p.endsWith(".html")?"text/html":p.endsWith(".woff2")?"font/woff2":"application/octet-stream";
     WebResourceResponse response=new WebResourceResponse(mime,null,getAssets().open(p.substring(1)));
     response.setResponseHeaders(Collections.singletonMap("Content-Security-Policy","default-src 'self'; style-src 'self' 'unsafe-inline'; frame-src 'none'; connect-src 'self' https://tiles.openfreemap.org; img-src 'self' data: https://tile.openstreetmap.org"));
     return response;
    }catch(Exception e){return fail();}
   }
  });
  web.loadUrl("https://"+HOST+"/index.html");
 }
 WebResourceResponse fail(){return new WebResourceResponse("text/plain","utf-8",502,"Unavailable",null,new ByteArrayInputStream(new byte[0]));}
 WebResourceResponse remote(String url)throws Exception{
  HttpURLConnection c=(HttpURLConnection)new URL(url).openConnection();
  c.setConnectTimeout(10000);c.setReadTimeout(18000);c.setRequestProperty("User-Agent","KursDrive/0.2 Android");
  return new WebResourceResponse("application/json","utf-8",c.getInputStream());
 }
 class Controls {
  @JavascriptInterface public boolean personal(){return !BuildConfig.MAP_KEY.isEmpty();}
  @JavascriptInterface public void suggest(int id,String query,double lat,double lon){
   runOnUiThread(()->{
    try{if(routing==null)routing=new Routing(web);routing.suggest(id,query,lat,lon);}
    catch(Exception e){web.evaluateJavascript("window.routeAnswer("+id+",null)",null);}
   });
  }
  @JavascriptInterface public void search(int id,String query,double lat,double lon){
   runOnUiThread(()->{
    try{if(routing==null)routing=new Routing(web);routing.find(id,query,lat,lon);}
    catch(Exception e){web.evaluateJavascript("window.routeAnswer("+id+",null)",null);}
   });
  }
  @JavascriptInterface public void route(int id,double x,double y,double x2,double y2){
   runOnUiThread(()->{
    try{if(routing==null)routing=new Routing(web);routing.query(id,x,y,x2,y2);}
    catch(Exception e){web.evaluateJavascript("window.routeAnswer("+id+",null)",null);}
   });
  }
  @JavascriptInterface public boolean yandex(){return base!=null;}
  @JavascriptInterface public void configureMapKit(){runOnUiThread(Drive.this::configureMap);}
  @JavascriptInterface public void move(double lat,double lon,double zoom,double density){
   runOnUiThread(()->{if(useMap)camera(lat,lon,zoom,density);});
  }
  @JavascriptInterface public void layers(boolean visible,boolean jams,boolean night){
   runOnUiThread(()->{
    useMap=visible;
    base.setVisibility(visible?View.VISIBLE:View.INVISIBLE);
    base.getMapWindow().getMap().setNightModeEnabled(night);
    traffic.setTrafficVisible(visible&&jams);
   });
  }
  @JavascriptInterface public void locate(boolean start){runOnUiThread(()->{
   if(start)startTracking(false);
   else{tracking=false;unsubscribe();}
  });}
  @JavascriptInterface public void startupLocation(){runOnUiThread(()->{webReady=true;tracking=true;begin();});}
  @JavascriptInterface public void locationSettings(boolean app){runOnUiThread(()->{
   tracking=true;
   if(app)openPermissions();else open(new Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS));
  });}
  @JavascriptInterface public void speak(String text){runOnUiThread(()->{
   if(text.isEmpty())tts.stop();
   else if(voiceReady)tts.speak(text,TextToSpeech.QUEUE_FLUSH,null,"turn");
   else notice("Установите русский голос в настройках синтеза речи");
  });}
  @JavascriptInterface public void launch(){runOnUiThread(()->{
   Intent i=getPackageManager().getLaunchIntentForPackage(MUSIC);
   if(i==null)notice("Установите Яндекс Музыку на магнитолу");else open(i);
  });}
  @JavascriptInterface public void settings(){runOnUiThread(()->open(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)));}
  @JavascriptInterface public String player(String cmd){
   try{
    ComponentName component=new ComponentName(Drive.this,Listener.class);
    if(!getSystemService(NotificationManager.class).isNotificationListenerAccessGranted(component))return "{}";
    for(MediaController c:getSystemService(MediaSessionManager.class).getActiveSessions(component)){
     if(!MUSIC.equals(c.getPackageName()))continue;
     PlaybackState state=c.getPlaybackState();
     boolean playing=state!=null&&state.getState()==PlaybackState.STATE_PLAYING;
     MediaController.TransportControls controls=c.getTransportControls();
     switch(cmd){
      case "next":controls.skipToNext();break;
      case "prev":controls.skipToPrevious();break;
      case "toggle":if(playing)controls.pause();else controls.play();break;
     }
     JSONObject data=new JSONObject().put("allowed",true).put("connected",true).put("playing",playing);
     MediaMetadata m=c.getMetadata();
     if(m!=null)data.put("title",m.getString(MediaMetadata.METADATA_KEY_TITLE)).put("artist",m.getString(MediaMetadata.METADATA_KEY_ARTIST));
     return data.toString();
    }
    return "{\"allowed\":true}";
   }catch(Exception e){return "{}";}
  }
 }
 static final String FINE=android.Manifest.permission.ACCESS_FINE_LOCATION;
 static final String COARSE=android.Manifest.permission.ACCESS_COARSE_LOCATION;
 boolean resumed,requesting,started,manualRequest,webReady;
 AlertDialog permissionDialog;
 void openPermissions(){
  try{startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,Uri.fromParts("package",getPackageName(),null)));}
  catch(RuntimeException e){open(new Intent(Settings.ACTION_MANAGE_APPLICATIONS_SETTINGS));}
 }
 void explainAccess(){
  if(isFinishing()||isDestroyed()||(permissionDialog!=null&&permissionDialog.isShowing()))return;
  permissionDialog=new AlertDialog.Builder(this)
   .setTitle(granted(COARSE)?"Доступна только примерная позиция":"Курс не получил доступ к местоположению")
   .setMessage("Для маршрута от вашей позиции нужен точный доступ. В настройках «Курса» откройте «Разрешения» → «Местоположение» и разрешите доступ при использовании приложения. Если есть переключатель «Точное местоположение», включите его.")
   .setPositiveButton("Открыть настройки",(d,id)->openPermissions())
   .setNeutralButton("Запросить доступ",(d,id)->requestAccess(true))
   .setNegativeButton("Позже",null).show();
 }
 void requestAccess(boolean manual){
  if(requesting||!resumed)return;
  requesting=true;
  manualRequest=manual;
  try{requestPermissions(new String[]{FINE,COARSE},1);}
  catch(RuntimeException e){requesting=false;locationState("denied");explainAccess();}
 }
 Location latest;
 boolean granted(String permission){return checkSelfPermission(permission)==android.content.pm.PackageManager.PERMISSION_GRANTED;}
 void locationState(String state){
  if(webReady&&tracking&&resumed)web.evaluateJavascript("window.gpsState('"+state+"')",null);
 }
 void startTracking(boolean first){
  tracking=true;
  if(requesting)return;
  if(!granted(FINE)&&(!first||!granted(COARSE))){
   requestAccess(!first);
   return;
  }
  begin();
 }
 public void onRequestPermissionsResult(int code,String[] p,int[] result){
  super.onRequestPermissionsResult(code,p,result);
  if(code!=1)return;
  requesting=false;
  if(tracking&&resumed)begin();
  if(!granted(FINE)&&(manualRequest||!granted(COARSE)))explainAccess();
 }
 void unsubscribe(){
  if(gps!=null)try{gps.removeUpdates(this);}catch(RuntimeException ignored){}
  latest=null;
 }
 void begin(){
  if(!webReady||!resumed||!tracking||requesting)return;
  unsubscribe();
  if(!granted(FINE)&&!granted(COARSE)){locationState("denied");return;}
  if(gps==null){locationState("missing");return;}
  boolean precise=granted(FINE),active=false,enabled=false;
  Location best=null;
  try{
   if(Build.VERSION.SDK_INT>=28&&!gps.isLocationEnabled()){locationState("off");return;}
   List<String> providers=gps.getAllProviders();
   for(String name:new String[]{"gps","fused","network"}){
    if(!providers.contains(name)||(!precise&&name.equals("gps")))continue;
    try{
     if(!gps.isProviderEnabled(name))continue;
     enabled=true;
     gps.requestLocationUpdates(name,1000,0,this,Looper.getMainLooper());
     active=true;
     Location cached=gps.getLastKnownLocation(name);
     if(usable(cached)&&(best==null||cached.getAccuracy()<best.getAccuracy()))best=cached;
    }catch(RuntimeException ignored){}
   }
  }catch(RuntimeException e){locationState("missing");return;}
  if(!precise)locationState("approximate");
  else if(active)locationState("waiting");
  else if(!enabled)locationState("off");
  else locationState("missing");
  if(best!=null)onLocationChanged(best);
 }
 boolean usable(Location fix){
  if(fix==null||!fix.hasAccuracy()||!Float.isFinite(fix.getAccuracy())||fix.getAccuracy()<=0)return false;
  long age=SystemClock.elapsedRealtimeNanos()-fix.getElapsedRealtimeNanos();
  return age>=0&&age<15000000000L&&Double.isFinite(fix.getLatitude())&&Double.isFinite(fix.getLongitude());
 }
 public void onLocationChanged(Location l){
  if(!tracking||!resumed||!usable(l))return;
  if(latest!=null){
   long gap=l.getElapsedRealtimeNanos()-latest.getElapsedRealtimeNanos();
   if(gap<0||(gap<700000000L&&l.getAccuracy()>=latest.getAccuracy())||
     (gap<6000000000L&&latest.getAccuracy()<90&&l.getAccuracy()>Math.max(90,latest.getAccuracy()*3)))return;
  }
  latest=l;
  float speed=l.hasSpeed()&&Float.isFinite(l.getSpeed())?l.getSpeed():0;
  float bearing=l.hasBearing()&&Float.isFinite(l.getBearing())?l.getBearing():0;
  web.evaluateJavascript("window.fix("+l.getLongitude()+","+l.getLatitude()+","+l.getAccuracy()+","+speed+","+bearing+","+granted(FINE)+")",null);
 }
 public void onProviderDisabled(String name){if(tracking&&resumed)begin();}
 public void onProviderEnabled(String name){if(tracking&&resumed)begin();}
 public void onStatusChanged(String name,int status,Bundle data){}
 protected void onStart(){super.onStart();if(base!=null){MapKitFactory.getInstance().onStart();base.onStart();}}
 protected void onStop(){if(base!=null){base.onStop();MapKitFactory.getInstance().onStop();}super.onStop();}
 protected void onPause(){resumed=false;unsubscribe();tts.stop();super.onPause();}
 protected void onResume(){
  super.onResume();resumed=true;
  if(!started){started=true;startTracking(true);}
  else if(tracking&&!requesting)begin();
 }
 protected void onDestroy(){unsubscribe();tts.shutdown();web.destroy();super.onDestroy();}
 public void onBackPressed(){web.evaluateJavascript("document.querySelector('dialog').open ? (document.querySelector('dialog').close(),true) : false",v->{if(!"true".equals(v))finish();});}
}
