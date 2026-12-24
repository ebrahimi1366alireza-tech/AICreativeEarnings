"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Capacitor, type PluginListenerHandle } from "@capacitor/core";
import { App } from "@capacitor/app";
import { Browser } from "@capacitor/browser";
import { LocalNotifications } from "@capacitor/local-notifications";
import { PushNotifications } from "@capacitor/push-notifications";

type Handoff = { id:string; action_type:string; title:string; description:string; provider_url:string; status:string; platform?:string|null; provider?:string|null; didit_session_id?:string|null; provider_status?:string|null; created_at:string };
const labels: Record<string,string> = {
 gmail_login_or_google_consent:"ورود Gmail یا رضایت گوگل", phone_verification:"تأیید شماره تلفن", passport_upload_or_scan:"بارگذاری یا اسکن پاسپورت",
 face_liveness:"اسکن چهره و زنده‌سنجی", kyc_identity_details:"اطلاعات هویتی KYC", kyc_address_proof:"مدرک آدرس",
 captcha:"تأیید CAPTCHA", legal_consent:"پذیرش قرارداد یا شرایط حقوقی", permission_consent:"مجوز دسترسی",
 final_confirmation:"تأیید نهایی", other_human_action:"اقدام انسانی"
};
const statusLabels: Record<string,string> = {pending_user:"منتظر اقدام شما",notified:"اعلان ارسال شد",opened:"صفحه سرویس باز شد",user_marked_complete:"شما انجام کار را اعلام کرده‌اید",verified:"تأییدشده توسط سرویس",rejected:"ردشده",expired:"منقضی",needs_review:"نیازمند بررسی"};
export default function HumanVerificationCenter() {
 const [items,setItems]=useState<Handoff[]>([]), [notice,setNotice]=useState("در حال بررسی کارهای منتظر..."), [kycConsent,setKycConsent]=useState(false), [kycLoading,setKycLoading]=useState(false);
 const pushListeners=useRef<PluginListenerHandle[]>([]);
 const pushRegistrationStarted=useRef(false);
 const refresh=useCallback(async()=>{try{const r=await fetch("/api/verification-handoffs",{cache:"no-store"});if(r.status===401){setNotice("برای دیدن کارهای منتظر، وارد حساب شو.");return;}const d=await r.json();if(!r.ok)throw new Error(d.error);const rows=(d.handoffs||[]) as Handoff[];setItems(rows);setNotice(rows.length?"کارهای نیازمند اقدام انسانی ذخیره شده‌اند.":"فعلاً کار تأیید انسانی در انتظارت نیست.");for(const item of rows){if(item.status==="pending_user"){const key="creativeops-handoff-notified-"+item.id;if(!localStorage.getItem(key)){void notify(item,true).then((sent)=>{if(sent)localStorage.setItem(key,"sent");});}}}}catch{setNotice("اتصال به فهرست کارهای تأیید انسانی برقرار نشد؛ بعداً دوباره تلاش می‌کنیم.");}},[]);
 useEffect(()=>{void refresh(); const timer=window.setInterval(()=>void refresh(),20000); let listener: {remove:()=>Promise<void>}|undefined;
  let appUrlListener: {remove:()=>Promise<void>}|undefined;
  if(Capacitor.isNativePlatform()){
   LocalNotifications.addListener("localNotificationActionPerformed",async event=>{const id=String(event.notification.extra?.handoffId||"");const providerUrl=String(event.notification.extra?.providerUrl||"");if(!id)return; if(/^https:\/\//i.test(providerUrl)){try{await Browser.open({url:providerUrl,presentationStyle:"popover"});}catch{/* Keep the in-app handoff available if browser launch fails. */}} window.location.href="/?verification_handoff="+encodeURIComponent(id);}).then(x=>listener=x).catch(()=>{});
   App.addListener("appUrlOpen",event=>{
    try{
     const url=new URL(event.url);
     if(url.protocol!=="aicreativeearnings:"||url.hostname!=="verification-handoff")return;
     const id=url.pathname.split("/").filter(Boolean)[0]||url.searchParams.get("id")||"";
     if(/^[0-9a-f-]{36}$/i.test(id))window.location.href="/?verification_handoff="+encodeURIComponent(id);
    }catch{/* Ignore malformed or unrelated app URLs. */}
   }).then(x=>appUrlListener=x).catch(()=>{});
  }
  const onVisible=()=>{if(document.visibilityState==="visible")void refresh();};document.addEventListener("visibilitychange",onVisible);
  return()=>{window.clearInterval(timer);document.removeEventListener("visibilitychange",onVisible);void listener?.remove();void appUrlListener?.remove();for(const handle of pushListeners.current)void handle.remove();pushListeners.current=[];pushRegistrationStarted.current=false;};
 },[refresh]);
 useEffect(()=>{const id=new URLSearchParams(window.location.search).get("verification_handoff");if(id){document.getElementById("handoff-"+id)?.scrollIntoView({behavior:"smooth",block:"center"});}},[items]);
 async function notify(item:Handoff, automatic=false):Promise<boolean>{
  const body={title:"اقدام شما برای ادامه کار لازم است",body:item.title, id:item.id};
  try{
   if(Capacitor.isNativePlatform()){
    let permission=await LocalNotifications.checkPermissions();
    // Background refresh must never trigger an OS permission prompt. Only an explicit
    // user tap on "یادآوری با اعلان" may request notification permission.
    if(permission.display!=="granted" && !automatic)permission=await LocalNotifications.requestPermissions();
    if(permission.display==="granted"){let notificationId=0;for(const char of item.id.replace(/-/g,""))notificationId=(notificationId*31+char.charCodeAt(0))&0x7fffffff;await LocalNotifications.schedule({notifications:[{id:notificationId||1,title:body.title,body:body.body,extra:{handoffId:item.id,providerUrl:item.provider_url},schedule:{at:new Date(Date.now()+1000)}}]});if(automatic){const update=await fetch("/api/verification-handoffs/"+item.id,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({status:"notified"})});if(!update.ok)setNotice("اعلان زمان‌بندی شد، اما ثبت وضعیت آن در سرور انجام نشد؛ کار در فهرست باقی می‌ماند.");}return true;}
    else setNotice(automatic ? "برای این کار اعلان خودکار ارسال نشد؛ می‌توانی با دکمه یادآوری، مجوز اعلان را فعال کنی." : "اجازه اعلان گوشی داده نشده؛ کار در فهرست داخل اپ باقی می‌ماند.");
   }else if("Notification" in window){
    let permission=Notification.permission;
    // Do not request browser permission during a background refresh.
    if(permission==="default" && !automatic)permission=await Notification.requestPermission();
    if(permission==="granted"){new Notification(body.title,{body:body.body,tag:item.id});if(automatic){const update=await fetch("/api/verification-handoffs/"+item.id,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({status:"notified"})});if(!update.ok)setNotice("اعلان ارسال شد، اما ثبت وضعیت آن در سرور انجام نشد؛ کار در فهرست باقی می‌ماند.");}return true;}
    else setNotice(automatic ? "برای این کار اعلان خودکار ارسال نشد؛ با دکمه یادآوری می‌توانی مجوز را فعال کنی." : "اعلان مرورگر مجاز نیست؛ کار در فهرست داخل اپ باقی می‌ماند.");
   }
  }catch{setNotice("ارسال اعلان ممکن نشد؛ کار همچنان در فهرست داخل اپ ذخیره است.");}
  return false;
 }
 async function enableNotifications(){
  try{
   if(Capacitor.isNativePlatform()){
    let permission=await LocalNotifications.checkPermissions();
    if(permission.display!=="granted")permission=await LocalNotifications.requestPermissions();
    if(permission.display==="granted"){
     if(Capacitor.getPlatform()==="android"){
      await PushNotifications.createChannel({id:"verification-handoffs",name:"تأییدهای موردنیاز",description:"یادآوری اقدام‌های انسانی لازم برای ادامه کار",importance:5,visibility:1,sound:"default"});
     }
     const existingPushPermission=await PushNotifications.checkPermissions();
     const pushPermission=existingPushPermission.receive==="granted"?existingPushPermission:await PushNotifications.requestPermissions();
     if(pushPermission.receive==="granted"&&!pushRegistrationStarted.current){
      pushRegistrationStarted.current=true;
      const registration=await PushNotifications.addListener("registration",async token=>{
       const response=await fetch("/api/push-tokens",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({token:token.value,platform:Capacitor.getPlatform()==="ios"?"ios":"android"})});
       if(!response.ok)setNotice("مجوز Push فعال شد، اما ثبت دستگاه در سرور ناموفق بود.");
       else setNotice("دستگاه برای دریافت Push ثبت شد؛ ارسال از سرور پس از تکمیل کلید امن Firebase فعال می‌شود.");
      });
      pushListeners.current.push(registration);
      const registrationError=await PushNotifications.addListener("registrationError",()=>setNotice("ثبت دستگاه در Firebase Push ناموفق بود؛ اعلان محلی همچنان قابل استفاده است."));
      pushListeners.current.push(registrationError);
      const received=await PushNotifications.addListener("pushNotificationReceived",notification=>setNotice("اعلان جدید: "+(notification.title||notification.body||"AI Creative")));
      pushListeners.current.push(received);
      const action=await PushNotifications.addListener("pushNotificationActionPerformed",event=>{
       const handoffId=String(event.notification.data?.handoffId||"");
       if(/^[0-9a-f-]{36}$/i.test(handoffId))window.location.href="/?verification_handoff="+encodeURIComponent(handoffId);
      });
      pushListeners.current.push(action);
      await PushNotifications.register();
     }else if(pushPermission.receive!=="granted")setNotice("مجوز Push داده نشد؛ اعلان محلی همچنان قابل استفاده است.");
     await LocalNotifications.schedule({notifications:[{id:2100000000,title:"اعلان‌های AI Creative فعال شد",body:"این اعلان آزمایشی محلی است؛ Push از راه دور پس از تکمیل اعتبارنامه سرور فعال می‌شود.",schedule:{at:new Date(Date.now()+3000)}}]});
     setNotice("مجوز اعلان فعال شد؛ ثبت دستگاه برای Push آغاز شد و اعلان آزمایشی محلی زمان‌بندی شد.");
    }else setNotice("مجوز اعلان گوشی داده نشد؛ کارها همچنان داخل اپ نمایش داده می‌شوند.");
   }else if("Notification" in window){
    let permission=Notification.permission;
    if(permission==="default")permission=await Notification.requestPermission();
    if(permission==="granted"){
     new Notification("اعلان‌های AI Creative فعال شد",{body:"این اعلان آزمایشی است؛ مراحل تأیید انسانی بعدی می‌توانند به گوشی اطلاع بدهند."});
     setNotice("مجوز اعلان مرورگر فعال شد و اعلان آزمایشی ارسال شد.");
    }else setNotice("مجوز اعلان مرورگر داده نشد؛ کارها همچنان داخل اپ نمایش داده می‌شوند.");
   }else setNotice("این محیط از اعلان مرورگر پشتیبانی نمی‌کند؛ فهرست داخل اپ در دسترس است.");
  }catch{setNotice("فعال‌سازی یا آزمایش اعلان‌ها ممکن نشد؛ تنظیمات اعلان Android را هم بررسی کن.");}
 }
 async function openProvider(item:Handoff){
  try{const opening=Capacitor.isNativePlatform()?Browser.open({url:item.provider_url,presentationStyle:"popover"}):Promise.resolve(window.open(item.provider_url,"_blank","noopener,noreferrer"));const r=await fetch("/api/verification-handoffs/"+item.id,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({status:"opened"})});if(!r.ok)throw new Error();await opening;await refresh();}
  catch{setNotice("بازکردن صفحه سرویس انجام نشد. پیوند فقط HTTPS است و می‌توانی آن را در مرورگر باز کنی.");}
 }
 async function startDiditKyc(){
  if(!kycConsent || kycLoading)return;
  setKycLoading(true);
  try{
   const response=await fetch("/api/kyc/didit/session",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({consent:true})});
   const data=await response.json().catch(()=>({}));
   if(!response.ok || typeof data.verificationUrl!=="string"){
    setNotice(data.error||"شروع احراز هویت انجام نشد؛ تنظیمات سرویس بررسی شود.");
    return;
   }
   setNotice(data.reused?"نشست احراز هویت قبلی باز می‌شود.":"نشست رسمی احراز هویت ساخته شد؛ پس از پایان، نتیجه از Didit دریافت می‌شود.");
   await refresh();
   if(Capacitor.isNativePlatform())await Browser.open({url:data.verificationUrl,presentationStyle:"popover"});
   else window.location.assign(data.verificationUrl);
  }catch{setNotice("بازکردن صفحه امن احراز هویت انجام نشد؛ کار در فهرست باقی می‌ماند.");}
  finally{setKycLoading(false);}
 }
 async function markComplete(item:Handoff){
  const r=await fetch("/api/verification-handoffs/"+item.id,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({status:"user_marked_complete"})});
  if(r.ok){setNotice("اعلام انجام مرحله ثبت شد؛ این به معنی تأیید نهایی KYC نیست. دستیار باید نتیجه سرویس را بررسی کند.");await refresh();}
  else setNotice("ثبت وضعیت انجام نشد؛ دوباره تلاش کن.");
 }
 return <section className="panel handoff-panel" id="human-verification-center">
  <div className="panel-head"><div><span className="eyebrow">HUMAN VERIFICATION HANDOFF</span><h2>تأییدهای موردنیاز از شما</h2></div><div className="handoff-actions"><span className="counter">{items.filter(x=>!["verified","rejected","expired"].includes(x.status)).length} مورد</span><button type="button" className="secondary" onClick={()=>void enableNotifications()}>فعال‌سازی و آزمایش اعلان</button></div></div>
  <p className="handoff-note">{notice} فهرست هنگام بازبودن اپ هر ۲۰ ثانیه تازه می‌شود. اعلان محلی اندروید پس از دریافت کار در اپ زمان‌بندی می‌شود؛ اعلان فوری از راه دور وقتی اپ کاملاً بسته است هنوز فعال نشده. اگر اعلان‌ها بسته باشند، کار همچنان در این فهرست می‌ماند.</p>
  <div className="didit-kyc-start">
   <strong>احراز هویت رسمی پاسپورت و چهره</strong>
   <p>با شروع این مرحله، صفحه امن Didit باز می‌شود. پاسپورت، سلفی، داده زیست‌سنجی و سیگنال‌های دستگاه/IP در صورت فعال‌بودن در گردش‌کار Didit پردازش می‌شوند. اپ فقط شناسه نشست و نتیجه را نگه می‌دارد و تصویر مدرک یا چهره را ذخیره نمی‌کند. در پلن رایگان Didit، داده تأیید ممکن است تا یک سال نزد Didit نگهداری شود. قبل از ادامه، <a href="/privacy/kyc" target="_blank" rel="noreferrer">اطلاعیه حریم خصوصی احراز هویت</a> را بخوان.</p>
   <label className="consent-row"><input type="checkbox" checked={kycConsent} onChange={event=>setKycConsent(event.target.checked)}/><span>اطلاعیه را خوانده‌ام و با ارسال پاسپورت، سلفی و داده‌های زیست‌سنجی به Didit برای احراز هویت موافقم.</span></label>
   <button type="button" disabled={!kycConsent||kycLoading} onClick={()=>void startDiditKyc()}>{kycLoading?"در حال اتصال...":"شروع احراز هویت رسمی"}</button>
  </div>
  {items.length===0?<div className="empty-state"><span>✓</span><strong>کار منتظری ثبت نشده</strong><p>به‌محض ثبت یک مرحله نیازمند هویت یا تأیید انسانی، اینجا نمایش داده می‌شود.</p></div>:
   <div className="handoff-list">{items.map(item=><article className="handoff-item" id={"handoff-"+item.id} key={item.id}>
    <div className="handoff-copy"><strong>{item.title}</strong><p>{labels[item.action_type]||"اقدام انسانی"}{item.platform?" · "+item.platform:""}</p><small>{statusLabels[item.status]||item.status}</small>{item.description?<p>{item.description}</p>:null}{item.provider==="didit"?<small>نتیجه رسمی Didit: {item.provider_status||"در انتظار نتیجه"}</small>:null}</div>
    <div className="handoff-actions"><button type="button" onClick={()=>void openProvider(item)}>بازکردن در Chrome</button><button type="button" className="secondary" onClick={()=>void notify(item)}>یادآوری با اعلان</button>{item.provider!=="didit"&&["pending_user","notified","opened","needs_review"].includes(item.status)?<button type="button" className="secondary" onClick={()=>void markComplete(item)}>کار را انجام دادم</button>:null}</div>
   </article>)}</div>}
  <p className="handoff-safety">رمز Gmail، کد یک‌بارمصرف، تصویر پاسپورت و اطلاعات چهره در این اپ ذخیره نمی‌شوند. اعلام «انجام دادم» فقط گزارش شماست، نه تأیید رسمی سرویس.</p>
 </section>;
}
