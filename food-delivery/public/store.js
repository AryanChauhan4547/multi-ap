'use strict';

const iconPaths = {
  briefcase: '<rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V4h8v3M3 12q9 5 18 0"/>',
  person: '<circle cx="12" cy="7" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2Z"/>',
  offer: '<path d="m12 2 3 2 4 1 1 4 2 3-2 3-1 4-4 1-3 2-3-2-4-1-1-4-2-3 2-3 1-4 4-1Z"/><path d="m9 15 6-6m-6 0h.1m5.9 6h.1"/>',
  help: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><path d="m6 6 3 3m6 6 3 3m0-12-3 3m-6 6-3 3"/>',
  cloche: '<path d="M3 16h18M5 15a7 7 0 0 1 14 0M2 20h20M12 8V6m-3-2 1-1m5 1 1-1"/>',
  pin: '<path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.6"/>',
  chevron: '<path d="m7 10 5 5 5-5"/>',
  receipt: '<path d="M5 3l2 1.5L9 3l3 1.5L15 3l2 1.5L19 3v18l-2-1.5-2 1.5-3-1.5L9 21l-2-1.5L5 21ZM8 9h8m-8 4h6"/>',
  bag: '<path d="M5 8h14l1 13H4L5 8Zm4 1V7a3 3 0 1 1 6 0v2"/>',
  arrow: '<path d="M4 12h16m-6-6 6 6-6 6"/>',
  upRight: '<path d="M6 18 18 6M6 6h12v12"/>',
  search: '<circle cx="10.4" cy="10.4" r="6.8"/><path d="m16 16 5 5"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
  heart: '<path d="M20.8 4.9a5.4 5.4 0 0 0-7.6 0L12 6l-1.2-1.1a5.4 5.4 0 0 0-7.6 7.6L12 21l8.8-8.5a5.4 5.4 0 0 0 0-7.6Z"/>',
  pizza: '<path d="M3 3c7-1 14 2 18 8L5 21 3 3Zm1 4c5 0 9 2 12 6"/><circle cx="8" cy="12" r="1"/>',
  burger: '<path d="M3 10a9 7 0 0 1 18 0ZM3 14l3-1 3 2 3-2 3 2 3-2 3 1M3 18h18l-2 3H5l-2-3Z"/>',
  coffee: '<path d="M3 8h14v6a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6Zm14 1h2a3 3 0 0 1 0 6h-2M7 3v2m4-2v2"/>',
  dessert: '<path d="m6 13 6 9 6-9H6Zm1-3a5 5 0 0 1 10 0a2 2 0 0 1 1 4H6a2 2 0 0 1 1-4Z"/>',
  chicken: '<path d="M12 5c3-4 9-2 9 2 0 5-3 8-7 8l-2-2-5 5c1 3-3 5-4 2-3-1-1-5 2-4l5-5c-1-3 0-5 2-6Z"/>',
  bowl: '<path d="M2 12h20c-1 5-4 8-10 8s-9-3-10-8Zm5 9h10M9 9l7-7m-2 7 6-5"/>',
  sandwich: '<path d="m3 14 13-11c2-1 5 2 4 4L8 20c-3 2-7-3-5-6Zm3 2 13-12"/>',
  tag: '<path d="M3 4h8l10 10-7 7L3 10V4Z"/><circle cx="7.5" cy="7.5" r="1"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  plus: '<path d="M5 12h14M12 5v14"/>',
  minus: '<path d="M5 12h14"/>'
};
const icon = name => '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + (iconPaths[name] || iconPaths.cloche) + '</svg>';
const byId = id => document.getElementById(id);
const esc = value => String(value).replace(/[&<>"']/g, ch => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'})[ch]);
const rupees = value => '₹' + value.toLocaleString('en-IN');
const storage = {
  read(key, fallback) {
    try { return JSON.parse(localStorage.getItem('dashdish.' + key)) ?? fallback; } catch { return fallback; }
  },
  write(key, value) {
    try { localStorage.setItem('dashdish.' + key, JSON.stringify(value)); } catch { /* Current tab still works. */ }
  }
};
let brands = [];
const menu = new Map();
let filter = 'All';
let view = '';
let activeBrand;
const cart = new Map();
const favorites = new Set(storage.read('favorites', []));
let profile = storage.read('profile', {name:'',address:''});
let orders = storage.read('orders', []);
let pending = storage.read('pending', null);
let sending = false;
let toastTimer;
const sheet = byId('sheet');
const sheetBody = byId('sheet-body');

function signal(message) {
  const notice = byId('notice');
  notice.textContent = message;
  notice.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { notice.hidden = true; }, 2200);
}

function showSheet(title, html, type) {
  view = type;
  sheet.dataset.view = type;
  byId('sheet-title').textContent = title;
  sheetBody.innerHTML = html;
  if (!sheet.open) sheet.showModal();
  sheetBody.scrollTop = 0;
  byId('sheet-title').focus({preventScroll:true});
}
function updateHeader() {
  byId('location-button').querySelector('b').textContent=profile.address?'Deliver to':'Other';
  byId('location-text').textContent = profile.address || 'Sector 17, Chandigarh';
  const count = [...cart.values()].reduce((sum, n) => sum + n, 0);
  byId('cart-count').textContent = count;
  byId('cart-count').toggleAttribute('data-empty',count===0);
  byId('cart-button').setAttribute('aria-label', 'Open cart, ' + count + ' items');
}
function categoryIcon(category) {
  const c = category.toLowerCase();
  if (c.includes('pizza')) return 'pizza';
  if (c.includes('burger')) return 'burger';
  if (c.includes('chicken')) return 'chicken';
  if (/coffee|café|cafe|drink/.test(c)) return 'coffee';
  if (/dessert|sweet|ice cream/.test(c)) return 'dessert';
  if (/sandwich|sub|wrap/.test(c)) return 'sandwich';
  return 'bowl';
}
function renderFilters() {
  byId('filters').innerHTML = '<button class="filter-chip" data-nav="filters">Filter '+icon('grid')+'</button><button class="filter-chip" data-nav="sort">Sort by '+icon('chevron')+'</button>'+
    ['All','Pure Veg','Under ₹150','Offers','Saved', ...(brands.some(b=>b.category===filter)?[filter]:[])].map(c=>'<button class="filter-chip" data-filter="'+esc(c)+'" aria-pressed="'+(filter===c)+'">'+esc(c==='All'?'All restaurants':c)+'</button>').join('');
}
const cheapest = b => Math.min(...b.items.map(i=>i.price));
const pureVeg = b => b.id==='haldirams';
let sortBy = 'Recommended';
function restaurantCard(b, chain=false) {
  const saved = favorites.has(b.id);
  const outlet = places.find(p=>matchingBrand(p)?.id===b.id);
  return '<article class="restaurant-card"><button type="button" class="menu-trigger" '+(chain?'data-chain':'data-brand')+'="'+esc(b.id)+'" aria-label="View '+esc(b.name)+' menu">'+
    '<span class="restaurant-photo"><img src="'+esc(b.image)+'" alt="" '+(chain?'':'loading="lazy"')+'><span class="time-badge">ITEMS AT '+rupees(cheapest(b))+'</span></span>'+
    '<span class="restaurant-info"><strong class="restaurant-name">'+esc(b.name)+'</strong><span class="card-meta">'+(outlet?icon('pin')+' '+outlet.km.toFixed(1)+' km away':esc(b.category))+'</span><span class="cuisines">'+esc(b.description)+'</span></span></button>'+
    (chain?'':'<button class="favorite-button" data-favorite="'+esc(b.id)+'" aria-label="Save '+esc(b.name)+'" aria-pressed="'+saved+'">'+icon('heart')+'</button>')+'</article>';
}
function renderBrands() {
  const query = byId('search').value.trim().toLowerCase();
  let found = brands.filter(b => (filter === 'All' || filter===b.category || filter==='Offers' || (filter==='Pure Veg' && pureVeg(b)) || (filter==='Under ₹150' && cheapest(b)<150) || (filter==='Saved' && favorites.has(b.id))) &&
    [b.name,b.category,b.description,...b.items.map(i=>i.name)].join(' ').toLowerCase().includes(query));
  if (sortBy==='Price: low to high') found.sort((a,b)=>cheapest(a)-cheapest(b));
  if (sortBy==='Name: A to Z') found.sort((a,b)=>a.name.localeCompare(b.name));
  const localChains = [...new Set(places.map(matchingBrand).filter(Boolean))];
  const featured = [...new Set([...localChains,...brands])].slice(0,10);
  byId('chain-rail').innerHTML = featured.map(b=>restaurantCard(b,true)).join('');
  byId('restaurant-grid').innerHTML = (filter==='Offers'?'<p class="grid-offer">LOCAL50 · ₹50 off local carts of ₹299 or more. Apply in cart.</p>':'') + (found.length ? found.map(b=>restaurantCard(b)).join('') : '<div class="empty-state"><h3>No matching restaurants</h3><p>Try another dish or change your filters.</p><button data-action="clear" class="outline-button">Show all restaurants</button></div>');
}
function quantityButton(item) {
  const n = cart.get(item.id) || 0;
  if (!n) return '<button type="button" class="outline-button add-button" data-change="1" data-item="'+esc(item.id)+'" aria-label="Add '+esc(item.name)+'">'+icon('plus')+' Add</button>';
  return '<div class="quantity"><button type="button" data-change="-1" data-item="'+esc(item.id)+'" aria-label="Remove one '+esc(item.name)+'">'+icon('minus')+'</button><span>'+n+'</span><button type="button" data-change="1" data-item="'+esc(item.id)+'" '+(n>=99?'disabled ':'')+'aria-label="Add one '+esc(item.name)+'">'+icon('plus')+'</button></div>';
}
let coupon = storage.read('coupon','');
function subtotal() { return [...cart].reduce((sum,[id,n])=>sum+menu.get(id).price*n,0); }
function discount() { return coupon==='LOCAL50' && subtotal()>=299 ? 50 : 0; }
function total() { return subtotal()-discount(); }
function bill() {
  return '<section class="bill"><h3>Bill details</h3><p><span>Item total</span><b>'+rupees(subtotal())+'</b></p>'+(discount()?'<p class="saving"><span>LOCAL50 savings</span><b>−₹50</b></p>':'')+'<div class="total-row"><strong>To pay</strong><strong>'+rupees(total())+'</strong></div></section>';
}
let dishQuery = '', dietFilter='All';
function menuItems() {
  const entries=activeBrand.items.filter(i=>i.name.toLowerCase().includes(dishQuery.toLowerCase()) && (dietFilter==='All' || i.diet===dietFilter));
  return entries.map(i=>'<div class="menu-row"><div><span class="diet '+i.diet+'" aria-label="'+i.diet+'"></span><strong>'+esc(i.name)+'</strong><p>'+rupees(i.price)+'</p></div>'+quantityButton(i)+'</div>').join('') || '<p>No matching dishes.</p>';
}
function renderMenu(b, keep=false) {
  if(!keep){dishQuery='';dietFilter='All';}
  activeBrand=b;
  const outlet=places.find(p=>matchingBrand(p)?.id===b.id);
  const site=b.orderUrl && /^https:\/\//.test(b.orderUrl)?'<a class="external-link" href="'+esc(b.orderUrl)+'" target="_blank" rel="noopener noreferrer">Restaurant website '+icon('upRight')+'</a>':'';
  showSheet(b.name,'<div class="menu-summary"><img class="menu-image" src="'+esc(b.image)+'" alt=""><div><b>'+esc(b.category)+'</b><p>'+esc(b.description)+'</p><p>Outlet · '+(outlet?esc(outlet.name)+' · '+outlet.km.toFixed(1)+' km':'Sample menu')+'</p>'+site+'</div></div>'+
    '<h3>Deals for you</h3><button data-nav="offers" class="deal-card">'+icon('offer')+'<span><b>Flat ₹50 off</b><small>LOCAL50 · On local orders of ₹299 or more</small></span></button>'+
    '<label class="dish-search">'+icon('search')+'<input id="dish-search" aria-label="Search for dishes" placeholder="Search for dishes" value="'+esc(dishQuery)+'"></label>'+
    '<div class="diet-filters">'+['All','Veg','Non-veg'].map(d=>'<button data-diet="'+d+'" aria-pressed="'+(dietFilter===d)+'">'+d+'</button>').join('')+'</div>'+
    '<details class="menu-group" open><summary>Recommended ('+b.items.length+')</summary><div id="dish-rows">'+menuItems()+'</div></details>'+
    (cart.size?'<button type="button" data-action="cart" class="cart-bar"><span>'+[...cart.values()].reduce((a,n)=>a+n,0)+' items · '+rupees(total())+'</span>View cart →</button>':''),'menu');
}
function renderCart() {
  if (!cart.size) {
    showSheet('Your cart is empty','<div class="empty-state"><p>Find a restaurant and add something you love.</p><button class="solid-button" data-action="browse">See restaurants near you</button></div>','cart');return;
  }
  showSheet('Your cart',[...cart].map(([id,n])=>{
    const i=menu.get(id);return '<div class="menu-row"><div><strong>'+esc(i.name)+'</strong><p>'+esc(i.brand)+' · '+rupees(i.price)+'</p></div>'+quantityButton(i)+'</div>';
  }).join('')+'<button data-nav="coupon" class="coupon-action">'+icon('offer')+(discount()?'LOCAL50 applied · Remove':coupon?'LOCAL50 saved · Add '+rupees(299-subtotal())+' more':'Apply coupon')+'</button>'+bill()+'<button data-action="checkout" class="solid-button">Continue to checkout '+icon('arrow')+'</button>','cart');
}
function renderAddress(checkout) {
  showSheet(checkout?'Secure checkout':'Delivery address',
    '<form id="delivery-form"><div class="checkout-contact">'+(checkout?'<h3>Contact details</h3>':'')+'<label class="field-label">Your name<input class="sheet-input" name="name" autocomplete="name" maxlength="100" '+(checkout?'required ':'')+'value="'+esc(profile.name)+'"></label>'+
    '<label class="field-label">Delivery address<textarea class="sheet-input" name="address" autocomplete="street-address" rows="3" required maxlength="600" placeholder="House, street, sector and city">'+esc(profile.address)+'</textarea></label>'+
    '</div>'+(checkout?'<div class="checkout-payment"><strong>Payment</strong><p>Local order · No online payment collected.</p></div><aside class="checkout-bill"><h3>Order summary</h3>'+[...cart].map(([id,n])=>'<p class="summary-line"><span>'+n+' × '+esc(menu.get(id).name)+'</span><b>'+rupees(menu.get(id).price*n)+'</b></p>').join('')+bill()+'<p class="checkout-note">Restaurant dispatch is arranged separately. Share the driver link with your courier for tracking.</p></aside>':'<button type="button" class="text-button" data-nav="locate">◎ Use my current location</button>')+
    '<p class="form-error" role="alert" id="form-error"></p><div class="sheet-actions"><button type="submit" class="solid-button">'+(checkout?'Create local order':'Save address')+'</button></div></form>',checkout?'checkout':'address');
}

function safeLink(path) {
  try {
    const url = new URL(path, location.origin);
    return url.origin === location.origin && /^https?:$/.test(url.protocol) ? url.href : '';
  } catch { return ''; }
}
function renderOrderLinks(order) {
  return '<div class="sheet-actions"><a class="solid-button" href="'+esc(safeLink(order.trackingUrl))+'">Track order '+icon('arrow')+'</a><button type="button" class="outline-button" data-driver="'+esc(order.trackingUrl)+'">Share driver link</button></div>';
}
function renderOrders() {
  showSheet('My orders',orders.length?orders.map(o=>'<div class="order-entry"><strong>'+esc(o.title)+'</strong><p>'+esc(new Date(o.time).toLocaleString())+' · '+rupees(o.total)+'</p>'+renderOrderLinks(o)+'</div>').join(''):'<div class="empty-state"><p>Orders you create on this device will appear here.</p><button type="button" class="solid-button" data-action="browse">Browse restaurants</button></div>','orders');
}
function setCart(id, delta) {
  if (!menu.has(id)) return;
  const n = Math.min(99,(cart.get(id)||0)+delta);
  if (n>0) cart.set(id,n); else cart.delete(id);
  storage.write('cart',Object.fromEntries(cart));
  updateHeader();
}
async function submitDelivery(form) {
  if (sending) return;
  const name = form.elements.name.value.trim();
  const address = form.elements.address.value.trim();
  const isCheckout = view === 'checkout';
  if (!address || (isCheckout && !name)) {
    byId('form-error').textContent = 'Please enter your delivery details.';
    return;
  }
  sending = true;
  const lookupButton = form.querySelector('[type=submit]');
  lookupButton.disabled = true;
  byId('close-sheet').disabled = true;
  byId('form-error').textContent = 'Locating your delivery address…';
  try {
    const area = await resolvedArea(address);
    if (profile.address !== address || !profile.area) saveArea(area,address,name);
    else { profile.name=name; storage.write('profile',profile); }
  } catch(error) {
    byId('form-error').textContent=error.message;
    return;
  } finally {
    sending=false; lookupButton.disabled=false; byId('close-sheet').disabled=false;
  }
  if (!isCheckout) { sheet.close(); viewArea(); return; }
  const items = [...cart].map(([id,quantity])=>({id,quantity}));
  sending=true;
  lookupButton.disabled=true;
  byId('close-sheet').disabled=true;
  const pickup = await nearestPickup(items);
  const body = JSON.stringify({name,address,items,destination:profile.area.point,pickup,...(discount()?{coupon}: {})});
  if (pending?.body !== body) {
    const bytes = crypto.getRandomValues(new Uint8Array(24));
    pending = {key:Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join(''),body};
    storage.write('pending',pending);
  }
  const submit = form.querySelector('[type=submit]');
  sending = true;
  submit.disabled = true;
  byId('close-sheet').disabled = true;
  submit.textContent = 'Creating order…';
  byId('form-error').textContent = '';
  try {
    const response = await fetch('/api/orders',{method:'POST',headers:{'Content-Type':'application/json','Idempotency-Key':pending.key},body});
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Unable to create order. Please try again.');
    if (!result.trackingUrl || !result.driverUrl || !safeLink(result.trackingUrl) || !safeLink(result.driverUrl)) throw new Error('Tracking details could not be read. Retry this order.');
    const order = {title:[...new Set(items.map(i=>menu.get(i.id).brand))].join(', '),time:Date.now(),total:result.total,trackingUrl:result.trackingUrl,driverUrl:result.driverUrl};
    orders = [order,...orders.filter(o=>o.trackingUrl!==order.trackingUrl)];
    storage.write('orders',orders);
    pending = null; storage.write('pending',pending);
    coupon=''; storage.write('coupon',''); cart.clear(); storage.write('cart',{}); updateHeader();
    showSheet('Order created','<p>Your local order is ready to track. Send the driver link to your courier so they can share their location.</p>'+renderOrderLinks(order),'success');
  } catch(error) {
    byId('form-error').textContent = error.message || 'Connection interrupted. Retry this order.';
    submit.disabled = false;
    submit.textContent = 'Retry order';
  } finally {
    sending = false;
    byId('close-sheet').disabled = false;
  }
}

document.querySelectorAll('[data-icon]').forEach(node => { node.innerHTML = icon(node.dataset.icon); });
byId('location-button').addEventListener('click',()=>renderAddress(false));
byId('cart-button').addEventListener('click',renderCart);
byId('orders-button').addEventListener('click',()=>navigate('account'));
byId('close-sheet').addEventListener('click',()=>sheet.close());
sheet.addEventListener('cancel',event=>{ if (sending) event.preventDefault(); });
sheet.addEventListener('click',event=>{
  if (event.target === sheet && !sending) {
    const bounds = sheet.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) sheet.close();
  }
});
byId('search').addEventListener('input',renderBrands);
byId('filters').addEventListener('click',event=>{
  const button = event.target.closest('[data-filter]');
  if (!button) return;
  filter = button.dataset.filter;
  byId('filters').querySelectorAll('button').forEach(chip=>chip.setAttribute('aria-pressed',String(chip === button)));
  renderBrands();
});
byId('restaurant-grid').addEventListener('click',event=>{
  const button = event.target.closest('button');
  if (!button) return;
  if (button.dataset.favorite) {
    const id = button.dataset.favorite;
    if (favorites.has(id)) favorites.delete(id); else favorites.add(id);
    storage.write('favorites',[...favorites]);
    renderBrands();
    const next = [...byId('restaurant-grid').querySelectorAll('[data-favorite]')].find(b=>b.dataset.favorite===id);
    (next || byId('filters').querySelector('[aria-pressed="true"]')).focus({preventScroll:true});
  } else if (button.dataset.brand) {
    const b = brands.find(b=>b.id===button.dataset.brand);
    if (b) renderMenu(b);
  } else if (button.dataset.action==='clear') {
    byId('search').value=''; filter='All'; renderFilters(); renderBrands();
  } else if (button.dataset.action==='reload') loadCatalog();
});
sheetBody.addEventListener('click',async event=>{
  const button = event.target.closest('button');
  if (!button || sending) return;
  if (button.dataset.change) {
    const {item,change} = button.dataset;
    setCart(item,Number(change));
    if (view==='menu') renderMenu(activeBrand,true); else renderCart();
    const sameItem = [...sheetBody.querySelectorAll('[data-item]')].filter(b=>b.dataset.item===item&&!b.disabled);
    (sameItem.find(b=>b.dataset.change===change)||sameItem[0])?.focus({preventScroll:true});
  } else if (button.dataset.driver) {
    const order = orders.find(o=>o.trackingUrl===button.dataset.driver);
    if (!order) return;
    const url = safeLink(order.driverUrl);
    const localHint = ['localhost','127.0.0.1','[::1]'].includes(location.hostname)
      ? '<p class="checkout-note">This link opens on this computer. For a courier on another device, open the storefront through a shared HTTPS address before creating the order.</p>' : '';
    showSheet('Driver link','<p>Send this private link to your courier. Anyone with it can update this order’s location and status.</p>'+localHint+'<label class="field-label">Private driver link<input class="sheet-input" id="driver-url" readonly value="'+esc(url)+'"></label><div class="sheet-actions"><button type="button" class="solid-button" data-action="copy">Copy driver link</button><a class="outline-button" href="'+esc(url)+'">Open driver view</a></div><p role="status" id="copy-status"></p>','driver');
  } else if (button.dataset.action==='copy') {
    const input=byId('driver-url');
    try {
      await navigator.clipboard.writeText(input.value);
      byId('copy-status').textContent='Driver link copied.';
    } catch {
      input.focus(); input.select(); byId('copy-status').textContent='Link selected. Copy it to share with your driver.';
    }
  } else if (button.dataset.action==='browse') {
    sheet.close(); byId('restaurants').scrollIntoView(); byId('search').focus({preventScroll:true});
  } else if (button.dataset.action==='cart') renderCart();
  else if (button.dataset.action==='checkout') renderAddress(true);
});
sheetBody.addEventListener('submit',event=>{
  if (event.target.id==='delivery-form') {
    event.preventDefault(); submitDelivery(event.target);
  }
});
async function loadCatalog() {
  try {
    const res=await fetch('/catalog.json');
    if (!res.ok) throw new Error();
    brands=await res.json();
    for (const brand of brands) for (const item of brand.items) menu.set(item.id,{...item,brand:brand.name});
    for (const [id,n] of Object.entries(storage.read('cart',{}))) if (menu.has(id) && Number.isInteger(n) && n>0 && n<=99) cart.set(id,n);
    updateHeader(); renderFilters(); renderBrands();
  } catch {
    byId('restaurant-grid').innerHTML='<div class="empty-state"><p>Couldn’t load the restaurant menus.</p><button type="button" class="outline-button" data-action="reload">Try again</button></div>';
  }
}
updateHeader();
document.addEventListener('DOMContentLoaded',loadCatalog);
