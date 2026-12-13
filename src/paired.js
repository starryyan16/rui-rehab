"use strict";
// Optional two-pane presenter. Each pane retains separate navigation and role selection.
const paired=window.parent!==window&&/^rui-demo-(admin|user)$/.test(window.name)?window.name.slice(9):"";
const isClientPane=paired==="user";
function relay(kind,value=""){
  if(paired)parent.postMessage({channel:"rui-pair",kind,value},"*");
}
function showScene(scene){
  if(!["home","booking","review","content","campaign"].includes(scene))return;
  if($("sheet").open)hideSheet();
  if(isClientPane){
    ui.uid=scene==="campaign"?"u-d":"u-a";
    if(scene==="booking"){
      navigate("visits",true);return bookSheet();
    }
    if(scene==="content")return navigate("library",true);
    if(scene==="campaign"){
      navigate("visits",true);document.querySelector(".activity")?.scrollIntoView({block:"center"});return;
    }
    navigate("today",true);
    if(scene==="review")return me().pause?safety():reportSheet(true);
  }else{
    ui.role=scene==="review"?"pro":"admin";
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
