const shelves={reading:"Читаю",want:"Хочу прочитать",read:"Прочитано",dropped:"Заброшено"};
const shelfKeys=Object.keys(shelves);
const palettes=["#4b1428","#25313d","#55212b","#30233f","#713044","#263d3c","#4a3027","#3d1830","#25283d","#603b32"];
const shelfLevels=[28,43,58,73,88];
let activeShelf="reading";
let books=JSON.parse(localStorage.getItem("bookverse-books")||"[]");
const row=document.getElementById("booksRow"),scene=document.getElementById("shelfScene"),dialog=document.getElementById("bookDialog"),form=document.getElementById("bookForm");
const detailDialog=document.getElementById("detailDialog");
let pendingMove=null,selectedBookId=null;
function save(){localStorage.setItem("bookverse-books",JSON.stringify(books))}
function openDB(){return new Promise((resolve,reject)=>{const req=indexedDB.open("BookverseFiles",1);req.onupgradeneeded=()=>req.result.createObjectStore("books");req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)})}
async function storeFile(id,file){const db=await openDB();return new Promise((resolve,reject)=>{const tx=db.transaction("books","readwrite");tx.objectStore("books").put(file,id);tx.oncomplete=()=>{db.close();resolve()};tx.onerror=()=>{db.close();reject(tx.error)}})}
async function getFile(id){const db=await openDB();return new Promise((resolve,reject)=>{const tx=db.transaction("books");const q=tx.objectStore("books").get(id);q.onsuccess=()=>{db.close();resolve(q.result||null)};q.onerror=()=>{db.close();reject(q.error)}})}
async function deleteFile(id){try{const db=await openDB();await new Promise((resolve,reject)=>{const tx=db.transaction("books","readwrite");tx.objectStore("books").delete(id);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error)});db.close()}catch{}}
function defaultPosition(index){const perShelf=8,shelfIndex=Math.floor(index/perShelf)%shelfLevels.length,slot=index%perShelf;return{x:9+slot*11.7,y:shelfLevels[shelfIndex],shelfIndex,slot}}
function nearestShelf(y){return shelfLevels.reduce((best,value,index)=>Math.abs(value-y)<Math.abs(shelfLevels[best]-y)?index:best,0)}
function showConfirm(position,book,element,oldPosition){
 pendingMove={book,position,oldPosition,element};let bar=document.getElementById("moveConfirm");
 if(!bar){bar=document.createElement("div");bar.id="moveConfirm";bar.className="move-confirm";bar.innerHTML='<span>Поставить книгу здесь?</span><button id="confirmMove">Поставить</button><button id="cancelMove">Отмена</button>';document.querySelector(".app-shell").appendChild(bar);
 bar.querySelector("#confirmMove").onclick=()=>{if(!pendingMove)return;pendingMove.book.position=pendingMove.position;save();bar.classList.remove("visible");pendingMove=null;notify("Место книги сохранено")};
 bar.querySelector("#cancelMove").onclick=()=>{if(!pendingMove)return;const p=pendingMove.oldPosition;pendingMove.element.style.left=p.x+"%";pendingMove.element.style.top=p.y+"%";bar.classList.remove("visible");pendingMove=null}}
 bar.classList.add("visible");
}
function makeBook(book,index){
 const el=document.createElement("button");el.type="button";el.className="book";el.dataset.id=book.id;
 const pos=book.position||defaultPosition(index);el.style.left=pos.x+"%";el.style.top=pos.y+"%";el.classList.add("book--"+(book.displayMode||"spine"));
 const originalHeight=book.height||Math.round(54+(index*7+book.title.length*3)%19),originalWidth=book.width||Math.round(14+(index*3)%7);
 const h=Math.max(28,Math.round(originalHeight*0.5)),w=Math.max(8,Math.round(originalWidth*0.5));
 el.style.setProperty("--height",h+"px");el.style.setProperty("--book-color",book.color||palettes[index%palettes.length]);el.style.width=w+"px";
 el.innerHTML='<span class="book-title"></span><span class="book-author"></span><span class="book-mark">✧</span>';
 el.querySelector(".book-title").textContent=book.title;el.querySelector(".book-author").textContent=book.author||"BOOKVERSE";el.setAttribute("aria-label",book.title);
 let startX=0,startY=0,moved=false,origin={x:pos.x,y:pos.y},raf=0,latest=null;
 el.addEventListener("pointerdown",e=>{if(pendingMove)return;e.preventDefault();moved=false;startX=e.clientX;startY=e.clientY;origin={x:parseFloat(el.style.left),y:parseFloat(el.style.top)};el.setPointerCapture(e.pointerId);el.classList.add("dragging")});
 el.addEventListener("pointermove",e=>{if(!el.hasPointerCapture(e.pointerId))return;const dx=e.clientX-startX,dy=e.clientY-startY;if(Math.abs(dx)+Math.abs(dy)>4)moved=true;if(!moved)return;const rect=scene.getBoundingClientRect();latest={x:Math.max(3,Math.min(97,origin.x+dx/rect.width*100)),y:Math.max(20,Math.min(95,origin.y+dy/rect.height*100))};if(!raf)raf=requestAnimationFrame(()=>{el.style.left=latest.x+"%";el.style.top=latest.y+"%";raf=0})});
 el.addEventListener("pointerup",e=>{if(el.hasPointerCapture(e.pointerId))el.releasePointerCapture(e.pointerId);el.classList.remove("dragging");if(moved&&latest){const si=nearestShelf(latest.y),slot=Math.max(0,Math.min(7,Math.round((latest.x-9)/11.7))),p={x:9+slot*11.7,y:shelfLevels[si],shelfIndex:si,slot};el.style.left=p.x+"%";el.style.top=p.y+"%";showConfirm(p,book,el,{x:origin.x,y:origin.y})}else if(!moved)openBookDetails(book.id)});
 el.addEventListener("pointercancel",()=>{el.classList.remove("dragging");el.style.left=origin.x+"%";el.style.top=origin.y+"%"});return el;
}
function render(){row.innerHTML="";books.filter(b=>b.status===activeShelf).forEach((b,i)=>row.appendChild(makeBook(b,i)))}
async function openBookDetails(id){
 const b=books.find(x=>x.id===id);if(!b)return;selectedBookId=id;
 document.getElementById("detailTitle").textContent=b.title;
 document.getElementById("detailAuthor").textContent=b.author||"Автор не указан";
 const fileLine=document.getElementById("detailFile");fileLine.textContent=b.fileName?"Прикреплён файл: "+b.fileName:"Файл книги пока не прикреплён.";
 const actions=document.getElementById("detailActions");actions.innerHTML="";
 const addAction=(label,fn,kind="")=>{const btn=document.createElement("button");btn.type="button";btn.className="detail-action "+kind;btn.textContent=label;btn.addEventListener("click",fn);actions.appendChild(btn)};
 addAction("Изменить подборку",()=>showCollectionPicker(b));
 addAction("Как разместить книгу",()=>showPlacementPicker(b));
 if(b.fileName)addAction("Открыть файл",async()=>{try{const file=await getFile(id);if(!file){notify("Файл не найден в этом браузере");return}const url=URL.createObjectURL(file),a=document.createElement("a");a.href=url;a.target="_blank";a.rel="noopener";a.click();setTimeout(()=>URL.revokeObjectURL(url),60000)}catch{notify("Не удалось открыть файл")}}); 
 addAction("Убрать книгу",()=>confirmRemoveBook(id),"quiet");
 document.getElementById("collectionPicker").hidden=true;
 detailDialog.showModal();
}
function showPlacementPicker(book){
 const actions=document.getElementById("detailActions");actions.innerHTML="";
 const heading=document.createElement("p");heading.className="remove-question";heading.textContent="Выбери, как будет выглядеть книга на полке";actions.appendChild(heading);
 [["spine","Корешком вперёд"],["stack","Лёжа стопкой"],["cover","Обложкой вперёд"]].forEach(([mode,label])=>{const btn=document.createElement("button");btn.type="button";btn.className="detail-action"+((book.displayMode||"spine")===mode?" selected":"");btn.textContent=label;btn.onclick=()=>{book.displayMode=mode;save();render();notify("Вид книги изменён");openBookDetails(book.id)};actions.appendChild(btn)});
 const shelfTitle=document.createElement("p");shelfTitle.className="remove-question";shelfTitle.textContent="На какую полку поставить?";actions.appendChild(shelfTitle);
 shelfLevels.forEach((level,i)=>{const btn=document.createElement("button");btn.type="button";btn.className="detail-action"+((book.position?.shelfIndex??0)===i?" selected":"");btn.textContent="Полка "+(i+1);btn.onclick=()=>{const p=defaultPosition(books.filter(x=>x.status===book.status&&x.id!==book.id).length);book.position={...p,shelfIndex:i,y:level};save();render();notify("Книга переставлена на полку "+(i+1));openBookDetails(book.id)};actions.appendChild(btn)});
 const back=document.createElement("button");back.type="button";back.className="detail-action quiet";back.textContent="Назад";back.onclick=()=>openBookDetails(book.id);actions.appendChild(back);
}
function showCollectionPicker(book){
 const picker=document.getElementById("collectionPicker"),choices=document.getElementById("collectionChoices");choices.innerHTML="";
 const intro=picker.querySelector("p");intro.textContent="Выбери подборку для «"+book.title+"»";
 shelfKeys.forEach(key=>{const btn=document.createElement("button");btn.type="button";btn.className="collection-choice"+(book.status===key?" current":"");btn.textContent=shelves[key]+(book.status===key?" · сейчас здесь":"");btn.addEventListener("click",()=>{book.status=key;book.position=defaultPosition(books.filter(x=>x.status===key&&x.id!==book.id).length);activeShelf=key;save();render();detailDialog.close();notify("Книга добавлена в подборку «"+shelves[key]+"»")});choices.appendChild(btn)});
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
const fileInput=document.getElementById("bookFile");fileInput.addEventListener("change",()=>{const f=fileInput.files[0];document.getElementById("fileNote").textContent=f?f.name+" · "+(f.size/1024/1024).toFixed(1)+" МБ":"Файл сохранится в этом браузере на твоём устройстве."});
form.addEventListener("submit",async e=>{e.preventDefault();const title=document.getElementById("bookName").value.trim();if(!title)return;const status=document.getElementById("bookStatus").value,file=fileInput.files[0],id=String(Date.now())+Math.random();const book={id,title,author:document.getElementById("bookAuthor").value.trim(),status,position:defaultPosition(books.filter(x=>x.status===status).length),color:palettes[books.length%palettes.length],height:56+(books.length*7)%17,width:14+(books.length*3)%7,fileName:file?.name||"",fileType:file?.type||""};if(file){try{await storeFile(id,file)}catch{notify("Не удалось сохранить файл. Проверь свободное место в браузере.");return}}books.push(book);activeShelf=status;save();render();form.reset();document.getElementById("fileNote").textContent="Файл сохранится в этом браузере на твоём устройстве.";dialog.close();notify(file?"Книга и файл добавлены":"Книга добавлена на полку")});
document.getElementById("bookStatus").value=activeShelf;
scene.addEventListener("click",e=>{if(e.target.closest(".book")||pendingMove)return;document.getElementById("bookStatus").value=activeShelf;openDialog()});
let touchX=0;scene.addEventListener("touchstart",e=>{if(e.target.closest(".book"))return;touchX=e.changedTouches[0].screenX},{passive:true});scene.addEventListener("touchend",e=>{if(e.target.closest(".book"))return;const d=e.changedTouches[0].screenX-touchX;if(Math.abs(d)<65)return;const i=shelfKeys.indexOf(activeShelf);activeShelf=shelfKeys[(i+(d<0?1:3))%4];render()},{passive:true});
render();
