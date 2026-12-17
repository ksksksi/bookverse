const shelves={reading:{title:"Читаю",description:"Истории, в которых ты сейчас живёшь"},want:{title:"Хочу прочитать",description:"Истории, которые однажды станут твоими"},read:{title:"Прочитано",description:"Миры, к которым ты уже прикоснулась"},dropped:{title:"Заброшено",description:"Истории, к которым, возможно, вернёшься"}};
const palettes=["#512333","#263b3b","#573b28","#332b49","#703b32","#26364a","#59402d","#43283c"];

// Координаты опорных поверхностей полок на иллюстрации (в процентах высоты сцены).
// Книги ставятся основанием на полку, а не в произвольные вертикальные ряды.
const shelfLevels=[56,70,84,97];
let activeShelf="reading";
let books=JSON.parse(localStorage.getItem("bookverse-books")||"[]");
const row=document.getElementById("booksRow"),empty=document.getElementById("emptyNote"),scene=document.getElementById("shelfScene"),dialog=document.getElementById("bookDialog"),form=document.getElementById("bookForm");

function save(){localStorage.setItem("bookverse-books",JSON.stringify(books))}
function defaultPosition(index){
 const perShelf=Math.max(1,Math.floor(82/11));
 const shelfIndex=Math.floor(index/perShelf)%shelfLevels.length;
 const slot=index%perShelf;
 return {x:9+slot*11.5,y:shelfLevels[shelfIndex],shelfIndex};
}
function nearestShelf(y){
 return shelfLevels.reduce((best,value,index)=>Math.abs(value-y)<Math.abs(shelfLevels[best]-y)?index:best,0);
}
function makeBook(book,index){
 const spine=document.createElement("button");
 spine.type="button";spine.className="book";spine.dataset.id=book.id;
 const pos=book.position||defaultPosition(index);
 spine.style.left=pos.x+"%";spine.style.top=(pos.y??shelfLevels[pos.shelfIndex||0])+"%";
 spine.style.setProperty("--height",(94+(index*19+book.title.length*7)%46)+"px");
 spine.style.background="linear-gradient(90deg,rgba(255,255,255,.13),transparent 13%, "+palettes[index%palettes.length]+" 27%,#170d13 100%)";
 spine.setAttribute("aria-label",book.title+(book.author?" — "+book.author:""));
 spine.innerHTML='<span class="book-title"></span><span class="book-author"></span>';
 spine.querySelector(".book-title").textContent=book.title;
 spine.querySelector(".book-author").textContent=book.author||"BOOKVERSE";
 let startX=0,startY=0,moved=false,originX=pos.x,originY=pos.y??shelfLevels[pos.shelfIndex||0];
 spine.addEventListener("pointerdown",e=>{
  if(e.button!==undefined&&e.button!==0)return;
  e.preventDefault();moved=false;startX=e.clientX;startY=e.clientY;
  originX=parseFloat(spine.style.left);originY=parseFloat(spine.style.top);
  spine.setPointerCapture(e.pointerId);spine.classList.add("dragging");
 });
 spine.addEventListener("pointermove",e=>{
  if(!spine.hasPointerCapture(e.pointerId))return;
  const dx=e.clientX-startX,dy=e.clientY-startY;
  if(Math.abs(dx)+Math.abs(dy)>5)moved=true;
  if(!moved)return;
  const rect=scene.getBoundingClientRect();
  const x=Math.max(4,Math.min(96,originX+dx/rect.width*100));
  const y=Math.max(18,Math.min(99,originY+dy/rect.height*100));
  spine.style.left=x+"%";spine.style.top=y+"%";
 });
 spine.addEventListener("pointerup",e=>{
  if(spine.hasPointerCapture(e.pointerId))spine.releasePointerCapture(e.pointerId);
  spine.classList.remove("dragging");
  if(moved){
   const x=parseFloat(spine.style.left);
   const shelfIndex=nearestShelf(parseFloat(spine.style.top));
   const position={x,y:shelfLevels[shelfIndex],shelfIndex};
   spine.style.left=x+"%";spine.style.top=position.y+"%";
   book.position=position;save();notify("Книга поставлена на полку");
  }else showBookActions(book.id);
 });
 spine.addEventListener("pointercancel",()=>{
  spine.classList.remove("dragging");
  if(moved){const shelfIndex=nearestShelf(parseFloat(spine.style.top));book.position={x:parseFloat(spine.style.left),y:shelfLevels[shelfIndex],shelfIndex};save()}
 });
 return spine;
}
function render(){
 const current=books.filter(book=>book.status===activeShelf);
 document.getElementById("shelfTitle").textContent=shelves[activeShelf].title;
 document.getElementById("shelfDescription").textContent=shelves[activeShelf].description;
 document.getElementById("bookCount").textContent=current.length;
 document.querySelectorAll(".shelf-tab").forEach(tab=>tab.classList.toggle("active",tab.dataset.shelf===activeShelf));
 row.innerHTML="";
 current.forEach((book,index)=>row.appendChild(makeBook(book,index)));
 empty.hidden=true;
}
function showBookActions(id){
 const book=books.find(item=>item.id===id);if(!book)return;
 const next=prompt("«"+book.title+"»\n\nВведи номер нового раздела:\n1 — Читаю\n2 — Хочу прочитать\n3 — Прочитано\n4 — Заброшено\n\n0 — удалить книгу");
 if(next==="0"){books=books.filter(item=>item.id!==id);save();render();notify("Книга убрана с полки");return}
 const keys=["reading","want","read","dropped"],key=keys[Number(next)-1];
 if(key){book.status=key;delete book.position;save();render();notify("Книга перемещена на другую полку")}
}
function notify(message){
 const toast=document.getElementById("toast");toast.textContent=message;
 toast.classList.add("show");setTimeout(()=>toast.classList.remove("show"),2200);
}
function openDialog(){dialog.showModal();document.getElementById("bookName").focus()}
document.querySelectorAll(".shelf-tab").forEach(tab=>tab.addEventListener("click",()=>{activeShelf=tab.dataset.shelf;render()}));
document.getElementById("addBookButton").addEventListener("click",openDialog);
document.getElementById("emptyAddButton")?.addEventListener("click",openDialog);
document.getElementById("closeDialog").addEventListener("click",()=>dialog.close());
form.addEventListener("submit",event=>{
 event.preventDefault();const title=document.getElementById("bookName").value.trim();if(!title)return;
 books.push({id:String(Date.now())+Math.random(),title,author:document.getElementById("bookAuthor").value.trim(),status:document.getElementById("bookStatus").value});
 activeShelf=document.getElementById("bookStatus").value;save();render();form.reset();dialog.close();notify("Книга появилась на полке");
});
document.getElementById("searchButton").addEventListener("click",()=>{
 const q=prompt("Найти книгу в твоей библиотеке:");
 if(q){const found=books.find(b=>b.title.toLowerCase().includes(q.toLowerCase())||(b.author||"").toLowerCase().includes(q.toLowerCase()));
  if(found){activeShelf=found.status;render();notify("Нашла: "+found.title)}else notify("Такой книги пока нет в библиотеке")}
});
document.getElementById("catalogButton").addEventListener("click",()=>notify("Общий каталог появится в следующем обновлении"));
document.getElementById("roomsButton").addEventListener("click",()=>notify("Дополнительные комнаты откроются после 15 книг"));
document.getElementById("profileButton").addEventListener("click",()=>notify("Профиль добавим на следующем этапе"));
let touchX=0;
scene.addEventListener("touchstart",e=>{if(e.target.closest(".book"))return;touchX=e.changedTouches[0].screenX},{passive:true});
scene.addEventListener("touchend",e=>{
 if(e.target.closest(".book"))return;
 const delta=e.changedTouches[0].screenX-touchX;if(Math.abs(delta)<55)return;
 const keys=Object.keys(shelves),i=keys.indexOf(activeShelf);
 activeShelf=keys[(i+(delta<0?1:3))%4];render();
},{passive:true});
render();