'use strict';

const cuisines = [
  ['Biryani','biryani','Biryani'], ['Pizzas','pizza','Pizza'], ['Burgers','burger','Burgers'],
  ['Rolls','rolls','Wraps'], ['North Indian','north-indian','Indian'], ['Chinese','chinese','Chinese'],
  ['Desserts','desserts','Desserts'], ['Ice Cream','ice-cream','Desserts']
];
byId('cuisine-rail').innerHTML=cuisines.map(([label,image,category])=>
  '<button data-cuisine="'+category+'" aria-label="Browse '+label+'"><img src="/cuisine/'+image+'.png" alt="'+label+'"></button>').join('');

function setFilter(value) {
  filter=value;
  byId('search').value='';
  renderFilters();
  renderBrands();
  byId('restaurants').scrollIntoView({block:'start'});
}
for (const controls of document.querySelectorAll('[data-controls]')) {
  const rail=byId(controls.dataset.controls);
  for (const [step,label] of [[-1,'Previous'],[1,'Next']]) {
    const button=document.createElement('button');
    button.type='button';
    button.setAttribute('aria-label',label+' '+(rail.id==='chain-rail'?'restaurant chains':'cuisines'));
    button.innerHTML=icon('arrow');
    button.addEventListener('click',()=>rail.scrollBy({left:step*rail.clientWidth*.75,behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'}));
    controls.appendChild(button);
  }
  function syncArrows() {
    controls.firstElementChild.disabled=rail.scrollLeft<=1;
    controls.lastElementChild.disabled=rail.scrollLeft+rail.clientWidth>=rail.scrollWidth-1;
  }
  new ResizeObserver(syncArrows).observe(rail);
  new MutationObserver(syncArrows).observe(rail,{childList:true});
  rail.addEventListener('scroll',syncArrows,{passive:true});
}
function navigate(action) {
  if (sending) return;
  switch (action) {
    case 'home': window.scrollTo({top:0}); break;
    case 'search':
      if(sheet.open) sheet.close();
      setFilter('All');byId('search').focus({preventScroll:true});break;
    case 'saved':
      if(sheet.open) sheet.close();
      setFilter('Saved');break;
    case 'orders': renderOrders();break;
    case 'locate':
      sheet.close();byId('nearby').scrollIntoView();byId('locate-me').click();break;
    case 'address': renderAddress(false);break;
    case 'account':
      showSheet(profile.name || 'Your account','<p>Manage your orders and delivery details on this device.</p><div class="account-links"><button data-nav="orders">My orders →</button><button data-nav="address">Delivery address →</button><button data-nav="saved">Saved restaurants →</button></div>','account');break;
    case 'offers':
      showSheet('Offers for you','<div class="offer-ticket">'+icon('offer')+'<h3>Flat ₹50 off</h3><p>On local orders of ₹299 or more.</p><strong>LOCAL50</strong></div><button class="solid-button" data-nav="redeem">Use this offer</button>','offers');break;
    case 'redeem':
      coupon='LOCAL50';storage.write('coupon',coupon);
      if(cart.size) renderCart();else {sheet.close();setFilter('All');signal('LOCAL50 saved for a cart of ₹299 or more.');}
      break;
    case 'coupon':
      if(discount()){coupon='';storage.write('coupon','');renderCart();}
      else navigate('offers');
      break;
    case 'help':
      showSheet('Help & support','<div class="help-list">'+[
        ['How do I track my order?','Open Account → My orders → Track order. The courier can share GPS from their driver link.'],
        ['How do I change my delivery pin?','Select a delivery address, open the nearby map and choose Adjust delivery pin.'],
        ['How do offers work?','Select Apply coupon in your cart. LOCAL50 saves ₹50 on local orders of ₹299 or more.'],
        ['Who handles my payment and delivery?','This independent local replica creates trackable orders. Arrange payment and dispatch directly with the restaurant.']
      ].map(([q,a])=>'<details><summary>'+q+'</summary><p>'+a+'</p></details>').join('')+'</div>','help');break;
    case 'sort':
    case 'filters': {
      const sorting=action==='sort';
      const options=sorting?['Recommended','Price: low to high','Name: A to Z']:['All','Pure Veg','Under ₹150','Saved',...new Set(brands.map(b=>b.category))];
      showSheet(sorting?'Sort by':'Filter restaurants','<form id="refine-form" data-mode="'+action+'"><div class="refine-options">'+options.map(v=>'<label><input type="radio" name="choice" value="'+esc(v)+'" '+(v===(sorting?sortBy:filter)?'checked':'')+'>'+esc(v)+'</label>').join('')+'</div><button class="solid-button">Show restaurants</button></form>',action);break;
    }
  }
}
document.addEventListener('click',event=>{
  const button=event.target.closest('button');
  if(!button || sending)return;
  if(button.dataset.nav) navigate(button.dataset.nav);
  if(button.dataset.chain) renderMenu(brands.find(b=>b.id===button.dataset.chain));
  if(button.dataset.cuisine) setFilter(button.dataset.cuisine);
  if(button.dataset.diet) {
    dietFilter=button.dataset.diet;
    sheetBody.querySelectorAll('[data-diet]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
    byId('dish-rows').innerHTML=menuItems();
  }
});
sheetBody.addEventListener('input',event=>{
  if(event.target.id==='dish-search') {
    dishQuery=event.target.value.trim();byId('dish-rows').innerHTML=menuItems();
  }
});
sheetBody.addEventListener('submit',event=>{
  const form=event.target;
  if(form.id!=='refine-form')return;
  event.preventDefault();
  const value=new FormData(form).get('choice');
  if(value && form.dataset.mode==='sort')sortBy=value;
  else if(value)filter=value;
  renderFilters();renderBrands();sheet.close();
});
