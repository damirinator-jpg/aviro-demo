import { asset, data } from '../data';
import { gestures } from '../gestures';
import { methods, toHash, type Route, type Method } from '../router';
import type { Screen } from '../screen';
import { el, escapeHtml as esc, icons, prefersReducedMotion } from '../utils';

type Shot = [string, string];
type Service = {
  tab: string;
  title: string;
  intro: string;
  products: string;
  estimate: string;
  example: string;
  photos: Shot[];
};
const services: Record<Method, Service> = {
  embroidery: {
    tab: 'Вышивка',
    title: 'Вышивка логотипа',
    intro:
      'Вышиваем монограммы, названия и логотипы нитями из полиэстера. В одном дизайне можно использовать до 12 цветов.',
    products: 'Халаты, полотенца, тапочки, наволочки, фартуки и салфетки.',
    estimate:
      'Укажите размер вышивки, число цветов и тираж. Мелкие детали рисунка иногда приходится упрощать.',
    example: 'Белые махровые халаты',
    photos: [
      ['v2', 'Монограмма на халате'],
      ['v36', 'Вышивка на полотенце'],
      ['v33', 'Логотип на тапочках'],
      ['v50', 'Эмблема на фартуке'],
    ],
  },
  print: {
    tab: 'Печать',
    title: 'Фирменная печать',
    intro:
      'Подбираем способ печати под материал и тираж. Доступны термопечать, флексография, офсетная и цифровая печать.',
    products: 'Упаковка косметики, дверные таблички, сумки, одежда и канцелярия.',
    estimate: 'Укажите материал, размеры изображения, число цветов и количество изделий.',
    example: 'Таблички на двери номеров',
    photos: [
      ['p9', 'Упаковка гостиничной косметики'],
      ['p1', 'Таблички на дверные ручки'],
      ['p16', 'Логотип на сумке'],
      ['p0', 'Серия фирменной упаковки'],
    ],
  },
  engraving: {
    tab: 'Гравировка',
    title: 'Гравировка на заказ',
    intro: 'Наносим логотипы и надписи лазером. По запросу обсудим глубокую или механическую гравировку.',
    products: 'Ручки, настольные аксессуары, предметы сервировки и подарки для гостей.',
    estimate:
      'Укажите материал изделия, размер рисунка, желаемую глубину и тираж. Стоимость зависит и от сложности макета.',
    example: 'Металлические ручки',
    photos: [
      ['g2', 'Гравировка на ручке'],
      ['g1', 'Надпись на чёрной поверхности'],
      ['g3', 'Золотистый знак на чёрном фоне'],
      ['g4', 'Пример гравировки в тон'],
    ],
  },
  labels: {
    tab: 'Бирки и эмблемы',
    title: 'Текстильные эмблемы и бирки',
    intro:
      'Для герба с мелкими деталями подойдёт тканая эмблема. Для маркировки изделий делаем жаккардовые бирки и ярлыки с печатью с одной или двух сторон.',
    products: 'Форма персонала, полотенца, постельное бельё и матрасы.',
    estimate:
      'Укажите размер, тираж и содержание бирки. Это могут быть логотип, состав, знаки ухода или штрихкод.',
    example: 'Тканые эмблемы для формы',
    photos: [
      ['t0', 'Фирменные текстильные бирки'],
      ['t3', 'Синяя тканая эмблема'],
      ['t2', 'Маркировка текстиля'],
      ['t4', 'Две стороны жаккардовой бирки'],
    ],
  },
};

function album(node: HTMLElement, shots: Shot[], showroom = false) {
  const box = node.querySelector<HTMLElement>('.work-album')!;
  const src = (index: number) => asset('spaces/' + shots[index][0] + '.jpg');
  box.innerHTML = `<div class="work-frame">
    <button class="work-zoom" aria-label="Увеличить фотографию"><img draggable="false" alt=""><span aria-hidden="true">${icons.plus}</span></button>
    </div>
    <figcaption><span aria-live="polite"></span><div>
      <button aria-label="Предыдущая фотография" data-step="-1">${icons.chevronLeft}</button>
      <b></b>
      <button aria-label="Следующая фотография" data-step="1">${icons.chevronRight}</button>
    </div></figcaption>
    ${showroom ? '' : `<div class="work-thumbs">${shots.map((s, i) => `<button aria-label="${s[1]}" data-photo="${i}"><img src="${src(i)}" alt=""></button>`).join('')}</div>`}
    <dialog class="work-light" aria-label="Увеличенная фотография">
      <button data-close aria-label="Закрыть">${icons.close}</button>
      <img alt="">
      <div><button data-step="-1" aria-label="Предыдущая фотография">${icons.chevronLeft}</button>
      <span aria-live="polite"></span>
      <button data-step="1" aria-label="Следующая фотография">${icons.chevronRight}</button></div>
    </dialog>`;
  const dialog = box.querySelector('dialog')!;
  let index = 0;
  function show(next: number) {
    index = (next + shots.length) % shots.length;
    box.querySelectorAll<HTMLImageElement>('.work-zoom img,dialog img').forEach((img) => {
      img.src = src(index);
      img.alt = shots[index][1];
    });
    box.querySelectorAll('[aria-live]').forEach((x) => (x.textContent = shots[index][1]));
    box.querySelector('b')!.textContent = `0${index + 1} / 0${shots.length}`;
    box
      .querySelectorAll('[data-photo]')
      .forEach((btn, i) => btn.setAttribute('aria-pressed', String(i === index)));
  }
  show(0);
  box.addEventListener('click', (ev) => {
    const btn = (ev.target as Element).closest('button');
    if (btn?.dataset.step) show(index + Number(btn.dataset.step));
    if (btn?.dataset.photo) show(Number(btn.dataset.photo));
    if (btn?.matches('.work-zoom')) dialog.showModal();
    if (btn?.hasAttribute('data-close') || ev.target === dialog) dialog.close();
  });
  box.addEventListener('keydown', (ev) => {
    if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') {
      ev.preventDefault();
      show(index + (ev.key === 'ArrowRight' ? 1 : -1));
    }
  });
  const clean = [box.querySelector<HTMLElement>('.work-frame')!, dialog].map((target) =>
    gestures(target, 'aviro-gallery', (d) => show(index + d), '[data-step],[data-close]'),
  );
  return () => {
    dialog.close();
    clean.forEach((f) => f());
  };
}

export function renderAbout(): Screen {
  const eco = 'https://viesnicupreces.lv/ru/tovari/in-house-gostinichnaya-kosmetika/';
  const node = el(`<article class="company about-av">
    <div class="company-split">
      <div class="intro-av">
        <p class="eyebrow">О нас · Рига, Латвия</p>
        <h1>Семейное дело<br>с 2004 года</h1>
        <p class="company-lead">Мы помогаем отелям, ресторанам, кафе и спа-центрам в странах Балтии подобрать текстиль, косметику и оборудование.</p>
        <p>AVIRO основали Винета и Роберт. В 2012 году к ним присоединился сын Мартиньш. Сегодня в нашем шоуруме в Риге можно сравнить образцы и собрать всё для своего проекта.</p>
        <div class="company-actions"><button class="btn" data-contact>Контакты и адрес <span aria-hidden="true">↓</span></button>
        <a class="av-link" href="#/catalog">Каталог товаров ${icons.arrowRight}</a></div>
      </div>
      <figure class="work-album showroom" aria-label="Шоурум AVIRO в Риге"></figure>
    </div>
    <section class="reasons">
      <h2>Почему выбирают AVIRO</h2>
      <div class="reason-grid">
        <div><h3>Один поставщик</h3><p>Для номера можно подобрать бельё и халаты, для ванной — косметику и дозаторы, для ресторана — столовый текстиль.</p></div>
        <div><h3>Образцы в Риге</h3><p>В шоуруме можно оценить плотность полотенец и сравнить оттенки тканей. Наличие нужной партии уточните на складе перед визитом.</p></div>
        <div><h3>Ваш фирменный стиль</h3><p>Логотип на халате, эмблема на форме или печать на упаковке помогают гостям запомнить ваш бренд.</p>
        <a class="av-link" href="#/personalization">Посмотреть примеры ${icons.arrowRight}</a></div>
      </div>
    </section>
    <aside class="av-eco"><h2>Выбор упаковки</h2>
      <div><p>Если в номерах используются многоразовые дозаторы, уточните, какое средство подходит для их заправки.</p>
      <div class="company-actions">${[
        ['dispenseri', 'Диспенсеры'],
        ['kanistri-5-litrov', 'Канистры 5 л'],
        ['eco-aksessuari', 'Аксессуары ECO'],
      ]
        .map(
          ([slug, name]) =>
            `<a class="av-link" target="_blank" rel="noopener noreferrer" href="${eco}${slug}">${name} ${icons.arrowRight}</a>`,
        )
        .join('')}</div></div>
    </aside>
    <section class="av-contacts" tabindex="-1">
      <h2>Контакты</h2>
      <div class="reason-grid">
        <div><h3>Офис и склад</h3><p>Jelgavas iela 38, 1-й этаж<br>Rīga, LV-1004, Латвия</p>
        <a class="av-link" target="_blank" rel="noopener noreferrer" href="https://www.google.com/maps/search/?api=1&amp;query=Jelgavas+iela+38+Riga+Latvia">Открыть на карте ${icons.arrowRight}</a></div>
        <div><h3>Часы работы</h3><p>Пн – Чт &nbsp; 10:00 – 16:00<br>Пт – Вс &nbsp; Закрыто</p><p>По рижскому времени</p></div>
        <div><h3>Связаться с нами</h3><a href="tel:+37167622571">+371 6762 2571</a><a href="tel:+37167621596">+371 6762 1596</a>
        <a href="mailto:aviro@viesnicupreces.lv">aviro@viesnicupreces.lv</a><a href="mailto:aviro@aviro.lv">aviro@aviro.lv</a></div>
      </div>
      <details><summary>Реквизиты SIA AVIRO</summary><p>Рег. № 40003660365 · НДС LV40003660365<br>Юридический адрес — Buru iela 1, Rīga, LV-1004, Латвия</p></details>
    </section>
  </article>`);
  const contacts = node.querySelector<HTMLElement>('.av-contacts')!;
  node.querySelector('[data-contact]')!.addEventListener('click', () => {
    contacts.focus({ preventScroll: true });
    contacts.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  });
  const dispose = album(
    node,
    [
      ['s2', 'Шоурум AVIRO в Риге'],
      ['s4', 'Образцы тканей и отделки'],
      ['s8', 'Оборудование для номеров'],
    ],
    true,
  );
  return { element: node, stageIndex: 1, stageLabel: 'О нас', dispose };
}

export function renderPersonalization(route: Extract<Route, { name: 'personalization' }>): Screen {
  const { method, qty } = route;
  const service = services[method];
  const item = route.item
    ? Object.values(data.categories)
        .flatMap((c) => c.items)
        .find((i) => i.id === route.item)
    : undefined;
  const product = item
    ? [item.name, item.specs['Артикул'] ? 'арт. ' + item.specs['Артикул'] : 'код ' + item.id].join(', ')
    : '';
  const node = el(`<article class="company customize-av">
    <div class="av-heading">
      <h1>Персонализация</h1>
      <nav aria-label="Способы персонализации">${methods.map((m) => `<a href="${esc(toHash({ ...route, method: m }))}" ${m === method ? 'aria-current="page"' : ''}>${services[m].tab}</a>`).join('')}</nav>
    </div>
    <div class="company-split">
      <figure class="work-album" aria-label="Примеры работ AVIRO"></figure>
      <section class="service-info">
        <p class="eyebrow">${['На текстиле', 'На изделиях и упаковке', 'На аксессуарах', 'Для текстиля'][methods.indexOf(method)]}</p>
        <h2>${service.title}</h2>
        <p class="company-lead">${service.intro}</p>
        <dl><div><dt>Для каких изделий</dt><dd>${service.products}</dd></div>
        <div><dt>Что нужно для расчёта</dt><dd>${service.estimate}</dd></div></dl>
        ${product ? `<p class="chosen-product">${esc(product)} · ${qty} шт.</p>` : ''}
        <div class="company-actions"><button class="btn" data-inquiry>Запросить расчёт ${icons.arrowRight}</button>
        <a class="av-link" href="tel:+37167622571">+371 6762 2571</a></div>
      </section>
    </div>
    <aside class="av-tip"><h3>Как подготовить логотип</h3><p>Приложите к письму чёткий файл с логотипом. Укажите, где разместить рисунок. Если сомневаетесь в выборе технологии, пришлите фото изделия и опишите желаемый результат.</p></aside>
    <dialog class="av-request" aria-labelledby="request-title">
      <button data-close aria-label="Закрыть">${icons.close}</button>
      <p class="eyebrow">${service.tab}</p><h2 id="request-title">Запрос расчёта</h2>
      <form>
        <label>Изделие<input required name="product" maxlength="160" placeholder="${service.example}" value="${esc(product)}"></label>
        <label>Количество, шт.<input required type="number" name="count" min="1" max="999999" step="1" inputmode="numeric" placeholder="50" value="${item ? qty : ''}"></label>
        <label>Пожелания<textarea name="design" maxlength="320" rows="3" placeholder="Размер, цвета и место нанесения"></textarea></label>
        <button class="btn">Подготовить письмо ${icons.arrowRight}</button>
      </form>
      <div class="av-draft" hidden>
        <label>Текст письма<textarea readonly rows="7"></textarea></label>
        <div class="company-actions"><a class="btn" data-mail>Открыть почту ${icons.arrowRight}</a>
        <button type="button" class="av-link" data-copy>Скопировать</button></div>
        <button class="av-link" type="button" data-edit>Изменить данные</button>
        <p role="status"></p>
      </div>
      <p class="mail-help">Получатель — aviro@viesnicupreces.lv. Прикрепите логотип и отправьте письмо в почтовом приложении. Сайт ничего не отправляет автоматически.</p>
    </dialog>
  </article>`);
  const dispose = album(node, service.photos);
  const dialog = node.querySelector<HTMLDialogElement>('.av-request')!;
  const form = dialog.querySelector('form')!;
  const draft = dialog.querySelector<HTMLElement>('.av-draft')!;
  const output = draft.querySelector('textarea')!;
  const status = draft.querySelector<HTMLElement>('[role=status]')!;
  const input = form.querySelector('input')!;
  input.addEventListener('input', () => input.setCustomValidity(''));
  node.querySelector('[data-inquiry]')!.addEventListener('click', () => dialog.showModal());
  dialog.querySelector('[data-close]')!.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) dialog.close();
  });
  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    if (!input.value.trim()) {
      input.setCustomValidity('Укажите изделие');
      input.reportValidity();
      return;
    }
    const fields = new FormData(form);
    const note = String(fields.get('design')).trim();
    output.value = [
      'Добрый день!',
      '',
      'Прошу рассчитать стоимость и указать срок выполнения заказа.',
      'Услуга — ' + service.title,
      'Изделие — ' + input.value.trim(),
      'Количество — ' + fields.get('count') + ' шт.',
      ...(note ? ['Пожелания — ' + note] : []),
      '',
      'Спасибо!',
    ].join('\n');
    draft.querySelector<HTMLAnchorElement>('[data-mail]')!.href =
      'mailto:aviro@viesnicupreces.lv?subject=' +
      encodeURIComponent('Запрос расчёта · ' + service.tab) +
      '&body=' +
      encodeURIComponent(output.value);
    status.textContent = '';
    form.hidden = true;
    draft.hidden = false;
    output.focus();
  });
  draft.querySelector('[data-edit]')!.addEventListener('click', () => {
    draft.hidden = true;
    form.hidden = false;
    input.focus();
  });
  draft.querySelector('[data-copy]')!.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(output.value);
      status.textContent = 'Текст скопирован.';
    } catch {
      output.focus();
      output.select();
      status.textContent = 'Текст выделен. Выберите «Копировать» на устройстве.';
    }
  });
  return {
    element: node,
    stageIndex: 1,
    stageLabel: 'Персонализация · ' + service.tab,
    dispose() {
      dialog.close();
      dispose();
    },
  };
}
