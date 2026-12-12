package ru.kurs.drive;
import com.yandex.mapkit.RequestPoint;
import com.yandex.mapkit.RequestPointType;
import com.yandex.mapkit.directions.DirectionsFactory;
import com.yandex.mapkit.directions.driving.*;
import com.yandex.mapkit.geometry.Point;
import com.yandex.mapkit.geometry.PolylinePosition;
import com.yandex.mapkit.geometry.Geometry;
import com.yandex.mapkit.search.*;
import com.yandex.mapkit.GeoObject;
import com.yandex.mapkit.GeoObjectCollection;
import java.util.*;
import org.json.*;
import android.webkit.WebView;

class Routing {
 final WebView view;
 final DrivingRouter router=DirectionsFactory.getInstance().createDrivingRouter(DrivingRouterType.ONLINE);
 DrivingSession session;
 final SearchManager search=SearchFactory.getInstance().createSearchManager(SearchManagerType.ONLINE);
 final SuggestSession suggestions=search.createSuggestSession();
 SuggestSession.SuggestListener suggestionListener;
 void suggest(int id,String query,double lat,double lon){
  suggestionListener=new SuggestSession.SuggestListener(){
   public void onResponse(SuggestResponse response){
    try{
     JSONArray data=new JSONArray();
     for(SuggestItem s:response.getItems()){
      if(s.getTitle()==null)continue;
      JSONObject obj=new JSONObject().put("name",s.getTitle().getText())
       .put("description",s.getSubtitle()==null?"":s.getSubtitle().getText())
       .put("query",s.getSearchText()).put("uri",s.getUri());
      if(s.getCenter()!=null)obj.put("c",pair(s.getCenter()));
      data.put(obj);
     }
     answer(id,data);
    }catch(Exception e){answer(id,null);}
   }
   public void onError(com.yandex.runtime.Error error){answer(id,null);}
  };
  com.yandex.mapkit.geometry.BoundingBox area=new com.yandex.mapkit.geometry.BoundingBox(
   new Point(Math.max(-85,lat-.16),Math.max(-180,lon-.3)),
   new Point(Math.min(85,lat+.16),Math.min(180,lon+.3)));
  suggestions.suggest(query,area,new SuggestOptions().setSuggestWords(false).setStrictBounds(false),suggestionListener);
 }
 Session address;
 Session.SearchListener listener;
 void find(int id,String query,double lat,double lon){
  if(address!=null)address.cancel();
  listener=new Session.SearchListener(){
   public void onSearchResponse(Response response){
    try{
     JSONArray data=new JSONArray();
     for(GeoObjectCollection.Item item:response.getCollection().getChildren()){
      GeoObject place=item.getObj();
      if(place==null||place.getName()==null)continue;
      for(Geometry g:place.getGeometry()){
       if(g.getPoint()==null)continue;
       data.put(new JSONObject().put("name",place.getName()).put("description",place.getDescriptionText()).put("c",pair(g.getPoint())));
       break;
      }
     }
     answer(id,data);
    }catch(Exception e){answer(id,null);}
   }
   public void onSearchError(com.yandex.runtime.Error error){answer(id,null);}
  };
  if(query.startsWith("ymaps:")||query.startsWith("yandexmaps:"))
   address=search.resolveURI(query,new SearchOptions(),listener);
  else address=search.submit(query,Geometry.fromPoint(new Point(lat,lon)),new SearchOptions().setResultPageSize(7),listener);
 }
 DrivingSession.DrivingRouteListener callback;
 Routing(WebView w){view=w;}
 RequestPoint point(double x,double y){return new RequestPoint(new Point(y,x),RequestPointType.WAYPOINT,null,null,null);}
 void query(int id,double x,double y,double x2,double y2){
  if(session!=null)session.cancel();
  callback=new DrivingSession.DrivingRouteListener(){
   public void onDrivingRoutes(List<DrivingRoute> routes){
    try{
     JSONArray result=new JSONArray();
     for(DrivingRoute r:routes)result.put(convert(r));
     answer(id,result);
    }catch(Exception e){answer(id,null);}
   }
   public void onDrivingRoutesError(com.yandex.runtime.Error error){answer(id,null);}
  };
  session=router.requestRoutes(Arrays.asList(point(x,y),point(x2,y2)),new DrivingOptions().setRoutesCount(3),new VehicleOptions(),callback);
 }
 void answer(int id,JSONArray result){view.evaluateJavascript("window.routeAnswer("+id+","+result+")",null);}
 JSONArray pair(Point p)throws JSONException{return new JSONArray().put(p.getLongitude()).put(p.getLatitude());}
 int index(PolylinePosition p,int n){return Math.min(n-1,p.getSegmentIndex()+(p.getSegmentPosition()>.5?1:0));}
 JSONObject convert(DrivingRoute route)throws JSONException{
  List<Point> points=route.getGeometry().getPoints();
  Weight w=route.getMetadata().getWeight();
  JSONArray coords=new JSONArray(),instructions=new JSONArray(),lights=new JSONArray();
  for(Point p:points)coords.put(pair(p));
  for(DrivingSection s:route.getSections()){
   Annotation a=s.getMetadata().getAnnotation();
   if(a==null)continue;
   instructions.put(new JSONObject().put("start",index(s.getGeometry().getBegin(),points.size())).put("end",index(s.getGeometry().getEnd(),points.size())).put("text",a.getDescriptionText()).put("action",a.getAction().name()).put("name",a.getToponym()));
  }
  for(TrafficLight t:route.getTrafficLights())lights.put(index(t.getPosition(),points.size()));
  return new JSONObject().put("duration",w.getTimeWithTraffic().getValue()).put("distance",w.getDistance().getValue()).put("geometry",new JSONObject().put("coordinates",coords)).put("instructions",instructions).put("lights",lights);
 }
}
