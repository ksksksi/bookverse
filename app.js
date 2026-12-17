const shelves={reading:"Читаю",want:"Хочу прочитать",read:"Прочитано",dropped:"Заброшено"};
const shelfKeys=Object.keys(shelves);
const palettes=["#4b1428","#25313d","#55212b","#30233f","#713044","#263d3c","#4a3027","#3d1830","#25283d","#603b32"];
// Six shelf ledges; books are packed from the left edge, row by row.
// Coordinates are relative to the tall portrait stage (not the visible browser viewport).
// Shelf baselines follow the actual horizontal boards in the background image.
// Calibrated to the six visible horizontal shelf boards in the full-screen hall.
// X values are centers of book spines, kept inside the three arch bays.
// Baselines match the six actual shelf boards in the full-screen background.
const shelfLevels=[26,32.5,39,45.5,52,58.5];
// Three usable bays: fill from the left edge of the first bay, then continue
// through the middle and right bays. Centers are evenly spaced to avoid overlap.
// Calibrated centers inside the three visible shelf bays.
// A 4% step leaves enough room even for a horizontal book.
const baySlots=[24,28,32,36,40, 48,52,56,60,64,68,72, 78,82,86,90,94];
const slotsPerShelf=baySlots.length;
const bayRanges=[[0,4],[5,11],[12,16]];
const bayIndexes=bayRanges.map(([start,end])=>Array.from({length:end-start+1},(_,i)=>start+i));
let activeShelf="reading";
let selectedShelfIndex=0;
let books=JSON.parse(localStorage.getItem("bookverse-books")||"[]");
const decorations=JSON.parse(localStorage.getItem("bookverse-decorations")||"[]");
// Personal one-time reset: only runs when the owner opens the explicit reset link.
if(new URLSearchParams(location.search).has("reset-library")){
 books=[];
 decorations.length=0;
 localStorage.removeItem("bookverse-books");
 localStorage.removeItem("bookverse-decorations");
 const cleanUrl=new URL(location.href);cleanUrl.searchParams.delete("reset-library");cleanUrl.searchParams.set("v","32");
 history.replaceState(null,"",cleanUrl.pathname+cleanUrl.search+cleanUrl.hash);
 try{const req=indexedDB.open("BookverseFiles",1);req.onsuccess=()=>{const db=req.result;if(db.objectStoreNames.contains("books")){const tx=db.transaction("books","readwrite");tx.objectStore("books").clear();tx.oncomplete=()=>db.close()}else db.close()}}catch{}
}
const row=document.getElementById("booksRow"),scene=document.getElementById("shelfScene"),dialog=document.getElementById("bookDialog"),form=document.getElementById("bookForm");
const detailDialog=document.getElementById("detailDialog");
let pendingMove=null,selectedBookId=null;
function save(){localStorage.setItem("bookverse-books",JSON.stringify(books))}
function openDB(){return new Promise((resolve,reject)=>{const req=indexedDB.open("BookverseFiles",1);req.onupgradeneeded=()=>req.result.createObjectStore("books");req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)})}
async function storeFile(id,file){const db=await openDB();return new Promise((resolve,reject)=>{const tx=db.transaction("books","readwrite");tx.objectStore("books").put(file,id);tx.oncomplete=()=>{db.close();resolve()};tx.onerror=()=>{db.close();reject(tx.error)}})}
async function getFile(id){const db=await openDB();return new Promise((resolve,reject)=>{const tx=db.transaction("books");const q=tx.objectStore("books").get(id);q.onsuccess=()=>{db.close();resolve(q.result||null)};q.onerror=()=>{db.close();reject(q.error)}})}
async function deleteFile(id){try{const db=await openDB();await new Promise((resolve,reject)=>{const tx=db.transaction("books","readwrite");tx.objectStore("books").delete(id);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error)});db.close()}catch{}}
function positionFor(shelfIndex,slot){const safeLevel=Math.max(0,Math.min(shelfLevels.length-1,Number(shelfIndex)||0));const safeSlot=Math.max(0,Math.min(slotsPerShelf-1,Number(slot)||0));return{x:baySlots[safeSlot],y:shelfLevels[safeLevel],shelfIndex:safeLevel,slot:safeSlot}}
function normalizedPosition(pos){
 const level=Math.max(0,Math.min(shelfLevels.length-1,Number(pos?.shelfIndex)||0));
 const slot=Math.max(0,Math.min(slotsPerShelf-1,Number(pos?.slot)||0));
 return positionFor(level,slot);
}
function resolvePosition(item){
 if(item.anchorId){
  const anchor=books.find(b=>b.id===item.anchorId)||decorations.find(d=>d.id===item.anchorId);
  if(anchor?.position){
   const p=normalizedPosition(anchor.position);
   const bayIndex=p.slot<=4?0:p.slot<=11?1:2;
   const bay=bayIndexes[bayIndex];
   const offset=item.relation==="left"?-1:item.relation==="right"?1:0;
   const targetSlot=Math.max(bay[0],Math.min(bay[bay.length-1],p.slot+offset));
   return positionFor(p.shelfIndex,targetSlot);
  }
 }
 return normalizedPosition(item.position);
}
function defaultPosition(index){return findFreePosition(activeShelf) || positionFor(0,0)}
function findFreePosition(status,shelfIndex=null,excludeId=null,bayIndex=null){
 const levels=shelfIndex===null?[0,1,2,3,4,5]:[shelfIndex];
 for(const level of levels){
  const allowed=bayIndex===null?Array.from({length:slotsPerShelf},(_,i)=>i):bayIndexes[bayIndex];
  const used=new Set(books.filter(b=>b.status===status&&b.id!==excludeId&&b.position?.shelfIndex===level).map(b=>b.position?.slot));
  for(const slot of allowed)if(!used.has(slot))return positionFor(level,slot);
 }
 return null;
}
function makeBook(book,index){
 const el=document.createElement("button");el.type="button";el.className="book";el.dataset.id=book.id;
 let pos=book.position;
 if(!pos||!Number.isInteger(pos.shelfIndex)||pos.shelfIndex<0||!Number.isInteger(pos.slot)||pos.slot<0||pos.slot>=slotsPerShelf){pos=findFreePosition(book.status)||positionFor(0,0);book.position=pos;save()}else{pos=normalizedPosition(pos);book.position=pos;}
 el.style.left=pos.x+"%";el.style.top=pos.y+"%";el.style.bottom="auto";el.style.bottom="auto";el.style.zIndex=String(10+(book.stackIndex||0));el.classList.add("book--"+(book.displayMode||"spine"));if(book.displayMode==="stack")el.style.transform="translate(-50%,-100%) translateY(-"+((book.stackIndex||0)*8)+"px)";
 const h=book.displayMode==="cover"?36:book.displayMode==="stack"?13:36,w=book.displayMode==="cover"?22:book.displayMode==="stack"?28:10;
 el.style.setProperty("--height",h+"px");el.style.setProperty("--book-color",book.color||palettes[index%palettes.length]);el.style.width=w+"px";
 el.innerHTML='<span class="book-title"></span><span class="book-author"></span><span class="book-mark">✧</span>';
 el.querySelector(".book-title").textContent=book.title;el.setAttribute("aria-label",book.title);
 el.addEventListener("click",()=>openBookDetails(book.id));
 return el;
}
function arrangeBooks(status){
 const items=books.filter(b=>b.status===status);
 if(!items.length)return;
 // Keep saved coordinates stable between renders and page reloads.
 // Reflow only when a newly added book has no valid saved slot.
 const needsLayout=items.some(b=>!b.position||
  !Number.isInteger(b.position.shelfIndex)||b.position.shelfIndex<0||
  b.position.shelfIndex>=shelfLevels.length||
  !Number.isInteger(b.position.slot)||b.position.slot<0||b.position.slot>=slotsPerShelf);
 if(!needsLayout)return;
 const groups=[];
 const seen=new Map();
 items.forEach((b,index)=>{
  const key=(b.series||"").trim().toLocaleLowerCase();
  if(key){
   if(!seen.has(key)){const g={key,items:[],first:index};seen.set(key,g);groups.push(g)}
   seen.get(key).items.push(b);
  }else groups.push({key:"single-"+b.id,items:[b],first:index});
 });
 groups.sort((a,b)=>a.first-b.first);
 let cursor=0;
 groups.forEach(group=>{
  group.items.sort((a,b)=>(Number(a.part)||999)-(Number(b.part)||999));
  group.items.forEach(book=>{
   const shelfIndex=Math.floor(cursor/slotsPerShelf);
   const slot=cursor%slotsPerShelf;
   if(shelfIndex<shelfLevels.length)book.position=positionFor(shelfIndex,slot);
   cursor++;
  });
 });
}
function render(){
 row.innerHTML="";
 arrangeBooks(activeShelf);
 const current=books.filter(b=>b.status===activeShelf);
 current.forEach((b,i)=>row.appendChild(makeBook(b,i)));
 current.forEach(b=>{if(b.position)b.position=normalizedPosition(b.position)});
 decorations.filter(d=>d.status===activeShelf).forEach((d,i)=>row.appendChild(makeDecoration(d,i)));
 books.forEach(b=>{if(b.position)b.position=normalizedPosition(b.position)});
 decorations.forEach(d=>{if(d.anchorId){const a=books.find(b=>b.id===d.anchorId)||decorations.find(x=>x.id===d.anchorId);if(a?.position)d.position=normalizedPosition(a.position)}else if(d.position)d.position=normalizedPosition(d.position)});
 save();
 localStorage.setItem("bookverse-decorations",JSON.stringify(decorations));
}
function makeDecoration(item,index){
 const el=document.createElement("button");el.type="button";el.className="decoration";const p=resolvePosition(item);el.style.left=p.x+"%";el.style.top=p.y+"%";el.textContent=item.symbol;el.title=item.label;
 el.addEventListener("click",()=>{const actions=document.getElementById("detailActions");actions.innerHTML="";document.getElementById("detailTitle").textContent=item.label;document.getElementById("detailAuthor").textContent="Украшение библиотеки";document.getElementById("detailFile").textContent="Можно убрать предмет с этой полки.";const btn=document.createElement("button");btn.className="detail-action quiet";btn.textContent="Убрать украшение";btn.onclick=()=>{const i=decorations.findIndex(x=>x.id===item.id);if(i>=0)decorations.splice(i,1);localStorage.setItem("bookverse-decorations",JSON.stringify(decorations));detailDialog.close();render()};actions.appendChild(btn);detailDialog.showModal()});
 return el;
}
function showDecorationAnchors(symbol,label,candidates){
 const actions=document.getElementById("detailActions");actions.innerHTML="";
 const heading=document.createElement("p");heading.className="remove-question";heading.textContent="Выбери место для предмета «"+label+"»";actions.appendChild(heading);
 if(candidates.length){
  [["left","Слева"],["right","Справа"],["stack","На стопку"]].forEach(([relation,caption])=>{
   const cap=document.createElement("p");cap.className="placement-hint";cap.textContent=caption;actions.appendChild(cap);
   candidates.forEach(target=>{const btn=document.createElement("button");btn.type="button";btn.className="detail-action";btn.textContent=target.title;btn.onclick=()=>{const item={id:String(Date.now())+Math.random(),status:activeShelf,anchorId:target.id,relation,position:{...target.position},symbol,label};decorations.push(item);localStorage.setItem("bookverse-decorations",JSON.stringify(decorations));detailDialog.close();render();notify(label+" размещена")};actions.appendChild(btn)});
  });
 }
 const free=document.createElement("button");free.type="button";free.className="detail-action quiet";free.textContent="Поставить на свободное место";free.onclick=()=>{const pos=findFreePosition(activeShelf);if(!pos){notify("Свободных мест на полках нет");return}decorations.push({id:String(Date.now())+Math.random(),status:activeShelf,position:pos,symbol,label});localStorage.setItem("bookverse-decorations",JSON.stringify(decorations));detailDialog.close();render();notify(label+" добавлена на полку")};actions.appendChild(free);
}
function addDecoration(){
 const choices=[["🎭","Венецианская маска"],["👻","Маска «Крик»"],["🗡️","Клинок"],["🌹","Алая роза"],["🥀","Чёрная роза"],["🕯️","Подсвечник"],["🗝️","Старинный ключ"],["⛓️","Цепи"],["⌛","Песочные часы"],["♟️","Шахматная фигура"],["🐦‍⬛","Ворон"],["🐍","Змея"],["🦇","Летучая мышь"],["🖤","Чёрное сердце"],["💎","Тёмный кристалл"],["📜","Старинное письмо"],["🧪","Таинственный флакон"],["📖","Старинная книга"]];
 const actions=document.getElementById("detailActions");actions.innerHTML="";document.getElementById("detailTitle").textContent="Украшения для полки";document.getElementById("detailAuthor").textContent="Выбери предмет для своей библиотеки";document.getElementById("detailFile").textContent="";
 choices.forEach(([symbol,label])=>{const btn=document.createElement("button");btn.className="detail-action";btn.textContent=symbol+"  "+label;btn.onclick=()=>{const candidates=books.filter(b=>b.status===activeShelf);showDecorationAnchors(symbol,label,candidates)};actions.appendChild(btn)});
 detailDialog.showModal();
}
async function openBookDetails(id){
 const b=books.find(x=>x.id===id);if(!b)return;selectedBookId=id;
 document.getElementById("detailTitle").textContent=b.title;
 document.getElementById("detailAuthor").textContent=b.author||"Автор не указан";
 const fileLine=document.getElementById("detailFile");fileLine.textContent=b.fileName?"Прикреплён файл: "+b.fileName:"Файл книги пока не прикреплён.";
 const actions=document.getElementById("detailActions");actions.innerHTML="";
 const addAction=(label,fn,kind="")=>{const btn=document.createElement("button");btn.type="button";btn.className="detail-action "+kind;btn.textContent=label;btn.addEventListener("click",fn);actions.appendChild(btn)};
 addAction("Изменить подборку",()=>showCollectionPicker(b));
 
 if(b.fileName)addAction("Открыть файл",async()=>{try{const file=await getFile(id);if(!file){notify("Файл не найден в этом браузере");return}const url=URL.createObjectURL(file),a=document.createElement("a");a.href=url;a.target="_blank";a.rel="noopener";a.click();setTimeout(()=>URL.revokeObjectURL(url),60000)}catch{notify("Не удалось открыть файл")}}); 
 addAction("Убрать книгу",()=>confirmRemoveBook(id),"quiet");
 document.getElementById("collectionPicker").hidden=true;
 detailDialog.showModal();
}
function chooseAnchor(book,relation){
 const actions=document.getElementById("detailActions");actions.innerHTML="";
 const heading=document.createElement("p");heading.className="remove-question";heading.textContent=relation==="stack"?"На какую книгу положить эту книгу?":"Рядом с какой книгой разместить?";actions.appendChild(heading);
 const candidates=books.filter(b=>b.id!==book.id&&b.status===book.status);
 candidates.forEach(target=>{const btn=document.createElement("button");btn.type="button";btn.className="detail-action";btn.textContent=target.title;btn.onclick=()=>{if(relation==="stack"){book.position={...target.position};book.displayMode="stack";book.stackIndex=1+Math.max(0,...books.filter(x=>x.position?.shelfIndex===target.position?.shelfIndex&&x.position?.slot===target.position?.slot).map(x=>x.stackIndex||0))}else{const slot=target.position.slot+(relation==="left"?-1:1);if(slot<0||slot>=slotsPerShelf){notify("Рядом с этой книгой нет свободного места");return}const occupied=books.some(x=>x.id!==book.id&&x.status===book.status&&x.position?.shelfIndex===target.position.shelfIndex&&x.position?.slot===slot);if(occupied){notify("Это место уже занято");return}book.position=positionFor(target.position.shelfIndex,slot);book.anchorId=target.id;book.relation=relation}save();render();notify("Книга размещена");openBookDetails(book.id)};actions.appendChild(btn)});
 const back=document.createElement("button");back.className="detail-action quiet";back.textContent="Назад";back.onclick=()=>showPlacementPicker(book);actions.appendChild(back);
}
function showPlacementPicker(book){
 const actions=document.getElementById("detailActions");actions.innerHTML="";
 const heading=document.createElement("p");heading.className="remove-question";heading.textContent="Выбери вид книги";actions.appendChild(heading);
 [["spine","Корешком"],["stack","Лёжа"],["cover","Обложкой"]].forEach(([mode,label])=>{const btn=document.createElement("button");btn.type="button";btn.className="detail-action"+((book.displayMode||"spine")===mode?" selected":"");btn.textContent=label;btn.onclick=()=>{book.displayMode=mode;save();render();notify("Вид книги изменён");openBookDetails(book.id)};actions.appendChild(btn)});
 const shelfTitle=document.createElement("p");shelfTitle.className="remove-question";shelfTitle.textContent="Размещение относительно другой книги";actions.appendChild(shelfTitle);
 [["left","Слева от книги"],["right","Справа от книги"],["stack","Положить на книгу"]].forEach(([relation,label])=>{const btn=document.createElement("button");btn.type="button";btn.className="detail-action";btn.textContent=label;btn.onclick=()=>chooseAnchor(book,relation);actions.appendChild(btn)});
 const shelfHeading=document.createElement("p");shelfHeading.className="remove-question";shelfHeading.textContent="Или выбрать свободную полку";actions.appendChild(shelfHeading);
 shelfLevels.forEach((level,i)=>{const btn=document.createElement("button");btn.type="button";btn.className="detail-action";btn.textContent="Полка "+(i+1);btn.onclick=()=>{const p=findFreePosition(book.status,i,book.id);if(!p){notify("На этой полке уже нет свободного места");return}book.position=p;save();render();notify("Книга аккуратно поставлена на полку "+(i+1));openBookDetails(book.id)};actions.appendChild(btn)});
 const back=document.createElement("button");back.type="button";back.className="detail-action quiet";back.textContent="Назад";back.onclick=()=>openBookDetails(book.id);actions.appendChild(back);
}
function showCollectionPicker(book){
 const picker=document.getElementById("collectionPicker"),choices=document.getElementById("collectionChoices");choices.innerHTML="";
 const intro=picker.querySelector("p");intro.textContent="Выбери подборку для «"+book.title+"»";
 shelfKeys.forEach(key=>{const btn=document.createElement("button");btn.type="button";btn.className="collection-choice"+(book.status===key?" current":"");btn.textContent=shelves[key]+(book.status===key?" · сейчас здесь":"");btn.addEventListener("click",()=>{book.status=key;book.position=findFreePosition(key, null, book.id);if(!book.position){notify("В этой подборке закончились свободные места");return}activeShelf=key;save();render();detailDialog.close();notify("Книга добавлена в подборку «"+shelves[key]+"»")});choices.appendChild(btn)});
 picker.hidden=false;
}
function confirmRemoveBook(id){
 const b=books.find(x=>x.id===id);if(!b)return;
 const actions=document.getElementById("detailActions");actions.innerHTML="";
 const question=document.createElement("p");question.className="remove-question";question.textContent="Убрать «"+b.title+"» из твоей библиотеки?";actions.appendChild(question);
 const yes=document.createElement("button");yes.type="button";yes.className="detail-action quiet";yes.textContent="Да, убрать";yes.onclick=async()=>{books=books.filter(x=>x.id!==id);save();await deleteFile(id);detailDialog.close();render();notify("Книга убрана")};actions.appendChild(yes);
 const no=document.createElement("button");no.type="button";no.className="detail-action";no.textContent="Оставить";no.onclick=()=>openBookDetails(id);actions.appendChild(no);
}
function notify(msg){const t=document.getElementById("toast");t.textContent=msg;t.classList.add("show");setTimeout(()=>t.classList.remove("show"),2200)}
function openDialog(){dialog.showModal();document.getElementById("bookName").focus()}
document.getElementById("closeDialog").addEventListener("click",()=>dialog.close());
document.getElementById("closeDetail").addEventListener("click",()=>detailDialog.close());
document.getElementById("addDecoration").addEventListener("click",addDecoration);
document.getElementById("addBook").addEventListener("click",()=>{openDialog()});

const fileInput=document.getElementById("bookFile");fileInput.addEventListener("change",()=>{const f=fileInput.files[0];document.getElementById("fileNote").textContent=f?f.name+" · "+(f.size/1024/1024).toFixed(1)+" МБ":"Файл сохранится в этом браузере на твоём устройстве."});
form.addEventListener("submit",async e=>{e.preventDefault();const title=document.getElementById("bookName").value.trim();if(!title)return;const status=document.getElementById("bookStatus").value,file=fileInput.files[0],id=String(Date.now())+Math.random();const book={id,title,author:document.getElementById("bookAuthor").value.trim(),status,position:null,series:document.getElementById("bookSeries").value.trim(),part:Number(document.getElementById("bookPart").value)||0,displayMode:document.getElementById("bookDisplay").value||"spine",color:palettes[books.length%palettes.length],fileName:file?.name||"",fileType:file?.type||""};if(file){try{await storeFile(id,file)}catch{notify("Не удалось сохранить файл. Проверь свободное место в браузере.");return}}books.push(book);activeShelf=status;save();render();form.reset();document.getElementById("fileNote").textContent="Файл сохранится в этом браузере на твоём устройстве.";dialog.close();notify(file?"Книга и файл добавлены":"Книга добавлена на полку")});
document.getElementById("bookStatus").value=activeShelf;
// Empty shelf taps do nothing; use the explicit Add Book control.
let touchX=0;let swipeEligible=false;scene.addEventListener("touchstart",e=>{swipeEligible=e.touches.length===1&&!e.target.closest("button,dialog,input,select");if(!swipeEligible)return;touchX=e.touches[0].screenX},{passive:true});scene.addEventListener("touchend",e=>{if(!swipeEligible||e.changedTouches.length!==1||e.touches.length>0){swipeEligible=false;return}const d=e.changedTouches[0].screenX-touchX;swipeEligible=false;if(Math.abs(d)<65)return;const i=shelfKeys.indexOf(activeShelf);activeShelf=shelfKeys[(i+(d<0?1:3))%4];render()},{passive:true});scene.addEventListener("touchcancel",()=>{swipeEligible=false},{passive:true});
render();
