"use strict";
// Optional two-pane presenter. Each pane retains separate navigation and role selection.
const paired=window.parent!==window&&/^rui-demo-(admin|user)$/.test(window.name)?window.name.slice(9):"";
const isClientPane=paired==="user";
function relay(kind,value=""){
  if(paired)parent.postMessage({channel:"rui-pair",kind,value},"*");
}
function sendDemoStep(a,result){
  // Send only a stage code. No answers, identifiers or media are copied into the presenter.
  let key=({submit:"submitted",confirm:"confirmed",arrive:"arrived",reschedule:"moved",cancel:"canceled",hold:"held",plan:"adopted",feedback:"recorded"})[a.type];
  if(a.type==="profile")key=a.screen.some(Boolean)?"flagged":me().approved?"approved":"intake";
  if(a.type==="report"&&a.kind==="身体不适")key="paused";
  if(a.type==="review"){
    const p=R.profile(result.state,a.uid);
    key=a.decision!=="continue"?"keep":R.eligible(p)?"approved":"wait";
  }
  if(a.type==="session"&&a.ended)key="course";
  if(a.type==="publish")key=result.state.published.includes(a.content)?"visible":"hidden";
  if(key)relay("progress",key);
}
function showScene(scene){
  if(!["home","booking","billing","review","content","campaign","intake","training"].includes(scene))return;
  if($("sheet").open)hideSheet();
  if(scene==="billing"){
    const preferred=R.booking(data,"AP-1008");
    const valid=b=>b?.status==="已到店"||b?.status==="已确认"&&b.confirmed.slice(0,10)<=today;
    const b=valid(preferred)?preferred:data.bookings.find(item=>item.uid==="u-a"&&valid(item))||data.bookings.find(valid);
    if(isClientPane)ui.uid=b?.uid||"u-a";
    else ui.role="admin";
    navigate(isClientPane?"visits":"appointments",isClientPane);
    if(!b)return relay("progress","none");
    showBooking(b.id);
    if(!isClientPane&&b.status==="已到店"){
      const order=visitOrder(b);
      relay("progress",order?order["状态"]==="已审核"?"audited":"settled":"arrived");
    }
    return;
  }
  if(isClientPane){
    ui.uid=scene==="campaign"?"u-d":scene==="intake"?"u-b":"u-a";
    if(scene==="booking"){
      navigate("visits",true);return bookSheet();
    }
    if(scene==="content")return navigate("library",true);
    if(scene==="campaign"){
      navigate("visits",true);document.querySelector(".activity")?.scrollIntoView({block:"center"});return;
    }
    navigate("today",true);
    if(scene==="review")return me().pause?safety():reportSheet(true);
    if(scene==="intake"){
      if(R.eligible(me())){relay("progress","approved");return safety();}
      return intake();
    }
    if(scene==="training"){
      if(!R.eligible(me())){relay("progress","wait");return safety();}
      if(R.rest(me(),today)){relay("progress","off");return navigate("plan",true);}
      return aiSheet();
    }
  }else{
    ui.role=["review","training","intake"].includes(scene)?"pro":"admin";
    if(scene==="intake")return reviewFilter("assessment");
    if(scene==="training"){
      navigate("users",false);return userDetail("u-a",true);
    }
    if(scene==="booking")return bookFilter("pending");
    if(scene==="review")return reviewFilter("pause");
    navigate(scene==="content"?"library":scene==="campaign"?"campaign":"home",false);
  }
}
if(paired){
  window.addEventListener("message",event=>{
    const msg=event.data;
    if(event.source!==window.parent||msg?.channel!=="rui-pair")return;
    if(msg.kind==="sleep"){if(playing)playing.audio.pause();$("clip")?.pause();return;}
    readExternal();
    const id=msg.value;
    if(msg.kind==="scene")return showScene(id);
    if(isClientPane){
      if(msg.kind==="new-visit"){navigate("visits",true);return bookSheet();}
      if(msg.kind==="as-patient"&&R.profile(data,id))return chooseIdentity(id);
      if(msg.kind==="cross-user"&&R.booking(data,id)){
        ui.uid=R.booking(data,id).uid;navigate("visits",true);showBooking(id);
      }
    }else{
      if(msg.kind==="cross-admin"&&R.booking(data,id)){
        navigate("appointments",false);showBooking(id);
      }
      if(msg.kind==="cross-review"&&R.profile(data,id)){
        if(ui.role==="desk")ui.role="admin";
        navigate("reviews",false);reviewDetail(id);
      }
    }
  });
  if(locked||memoryOnly)relay("storage");
}
