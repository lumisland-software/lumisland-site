// The source PNGs are also ordinary links, including when dialog is unavailable.
(() => {
  const viewer = document.querySelector('.screen-viewer');
  if (!viewer) return;
  const get = selector => viewer.querySelector(selector);
  const image = new Image();
  const stage = get('.viewer-stage');
  const zoom = get('.viewer-zoom');
  const collections = new Map();
  let active;
  function setZoom(on) {
    zoom.setAttribute('aria-pressed',String(on));
    stage.classList.toggle('zoomed',on);
    stage.scrollTop = stage.scrollLeft = 0;
  }
  function show(item, i) {
    const {slides,caption,count} = item;
    item.index = (i + slides.length) % slides.length;
    const source = slides[item.index].querySelector('img');
    slides.forEach((slide,n) => slide.hidden = n !== item.index);
    [...caption.children].forEach((label,n) => label.hidden = n !== item.index);
    count.textContent = (item.index+1) + ' / ' + slides.length;
    if (item === active) {
      get('strong').textContent = source.alt;
      get('.viewer-toolbar span').textContent = count.textContent;
      if (!image.isConnected) stage.append(image);
      image.src = source.src;
      image.alt = source.alt;
      setZoom(false);
    }
  }
  function open(item, i) {
    active = item;
    show(item, i);
    viewer.showModal();
    get('.viewer-close').focus({preventScroll:true});
    document.dispatchEvent(new Event('gallerychange'));
  }
  function bind(link,item,i) {
    if (!viewer.showModal) return;
    link.addEventListener('click',e => {
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      open(item,i);
    });
  }
  for (const figure of document.querySelectorAll('.screens')) {
    const item = {index:0,slides:[...figure.querySelectorAll('.screen-slide')],
      caption:figure.querySelector('figcaption > span'),count:figure.querySelector('.slide-controls span')};
    collections.set(figure.dataset.app,item);
    figure.querySelector('.slide-controls').hidden = false;
    figure.querySelector('.screen-prev').addEventListener('click',() => show(item,item.index-1));
    figure.querySelector('.screen-next').addEventListener('click',() => show(item,item.index+1));
    item.slides.forEach((slide,i) => bind(slide,item,i));
  }
  for (const link of document.querySelectorAll('.detail-slide')) {
    bind(link,collections.values().next().value,Number(link.dataset.index));
  }
  if (!viewer.showModal) return;
  const step = direction => show(active,active.index + direction);
  get('.viewer-close').addEventListener('click',() => viewer.close());
  get('.viewer-prev').addEventListener('click',() => step(-1));
  get('.viewer-next').addEventListener('click',() => step(1));
  viewer.addEventListener('keydown',e => {
    if (!stage.classList.contains('zoomed') && ['ArrowLeft','ArrowRight'].includes(e.key)) {
      e.preventDefault();
      step(e.key === 'ArrowLeft' ? -1 : 1);
    }
  });
  for (const target of [image,zoom]) {
    target.addEventListener('click',() => setZoom(!stage.classList.contains('zoomed')));
  }
  viewer.addEventListener('click',e => { if (e.target === viewer) viewer.close(); });
  viewer.addEventListener('close',() => {
    active = null;
    document.dispatchEvent(new Event('gallerychange'));
  });
})();
