    let books = [];
    let basket = [];
    let activeBookId = null;

    // Authentication uses an HttpOnly session cookie managed by the server.

async function updateAuthUI() {
  const authBtn = document.getElementById('authBtn');
  const statusText = document.getElementById('statusText');

  try {
    const response = await fetch('/api/me');

    if (response.status === 401) {
      authBtn.textContent = 'Login / Register';
      authBtn.onclick = openAuthModal;
      statusText.textContent =
        'Welcome to Bookshop — Enjoy browsing our collection!';
      return;
    }

    if (!response.ok) {
      throw new Error('Session verification failed');
    }

    const data = await response.json();
    const user = data?.user;

    if (
      !user ||
      typeof user.name !== 'string' ||
      typeof user.email !== 'string' ||
      typeof user.role !== 'string'
    ) {
      throw new Error('Invalid session response');
    }

    authBtn.textContent = `Logout (${user.name})`;
    authBtn.onclick = logout;

    statusText.textContent =
      `Logged in as ${user.email} (Role: ${user.role})`;

  } catch {
    authBtn.textContent = 'Retry Session Check';
    authBtn.onclick = updateAuthUI;

    statusText.textContent =
      'Unable to verify your session. Please check your connection and try again.';
  }
}

async function logout() {
  const response = await fetch('/api/logout', { method: 'POST' });

  if (!response.ok) {
    throw new Error('Logout request failed');
  }
  await updateAuthUI();
}


    let catalogueBooks = [];

function applyCatalogueFilters() {
  const category =
    document.getElementById('categoryFilter').value;

  const sort =
    document.getElementById('sortFilter').value;

  let filteredBooks = [...catalogueBooks];

  if (category !== 'all') {
    filteredBooks = filteredBooks.filter(
      book => book.category === category
    );
  }

  if (sort === 'price-low') {
    filteredBooks.sort(
      (a, b) => Number(a.price) - Number(b.price)
    );
  }

  if (sort === 'price-high') {
    filteredBooks.sort(
      (a, b) => Number(b.price) - Number(a.price)
    );
  }

  if (sort === 'title') {
    filteredBooks.sort(
      (a, b) => a.title.localeCompare(b.title)
    );
  }

  document.getElementById('resultCount').textContent =
    `${filteredBooks.length} books found`;

  renderBooks(filteredBooks);
}

function resetCatalogueFilters() {
  document.getElementById('categoryFilter').value = 'all';
  document.getElementById('sortFilter').value = 'default';

  applyCatalogueFilters();
}
    async function loadBooks() {
      document.getElementById('searchBanner').replaceChildren();
      document.getElementById('searchInput').value = '';
      const res = await fetch('/api/books');
      if (!res.ok) throw new Error('Catalogue request failed');

      const loadedBooks = await res.json();

      if (!Array.isArray(loadedBooks)) {
        throw new Error('Invalid catalogue response');
      }

      books = loadedBooks;
      catalogueBooks = [...books];
      resetCatalogueFilters();
    }


    function renderBooks(list) {
      const grid = document.getElementById('bookGrid');
      grid.replaceChildren();

      // SECURITY: Create DOM elements without interpreting
      // catalogue data as executable HTML.
      function createNode(tag, className, content) {
        const element = document.createElement(tag);

        if (className) {
          element.className = className;
        }

        if (content !== undefined) {
          element.textContent = String(content ?? '');
        }

        return element;
      }

      list.forEach(b => {
        const bookId = Number(b.id);

        const card = createNode('div', 'card');

        const coverArea = createNode('div', 'book-cover-area');
        coverArea.setAttribute('aria-hidden', 'true');

        const cover = createNode(
          'div',
          `book-cover cover-${bookId % 6}`
        );

        const edition = createNode(
          'span',
          'cover-edition',
          'BOOKSHOP COLLECTION'
        );

        const decoration = createNode(
          'span',
          'cover-decoration',
          '◆'
        );

        const coverNumber = createNode(
          'span',
          'cover-number',
          String(bookId).padStart(2, '0')
        );

        cover.append(edition, decoration, coverNumber);
        coverArea.appendChild(cover);

        const information = createNode('div');

        const category = createNode('span', 'badge', b.category);
        const title = createNode('h3', '', b.title);
        const author = createNode('div', 'author', `by ${b.author}`);
        const description = createNode('p', 'desc', b.description);

        information.append(category, title, author, description);

        const priceRow = createNode('div', 'price-row');

        const price = createNode(
          'span',
          'price',
          `£${Number(b.price).toFixed(2)}`
        );

        const actions = createNode('div', 'card-actions');

        const detailsButton = createNode(
          'button', 'secondary', 'Details'
        );

        detailsButton.addEventListener('click', () => {
          openBookDetails(bookId);
        });

        const reviewsButton = createNode(
          'button', 'secondary', 'Reviews'
        );

        reviewsButton.addEventListener('click', () => {
          openReviews(bookId, String(b.title ?? ''));
        });

        const addButton = createNode('button', '', 'Add');

        addButton.addEventListener('click', () => {
          addToBasket(bookId);
        });

        actions.append(detailsButton, reviewsButton, addButton);
        priceRow.append(price, actions);

        card.append(coverArea, information, priceRow);
        grid.appendChild(card);
      });
    }


    async function handleSearch(e) {
      e.preventDefault();
      const q = document.getElementById('searchInput').value;
      const res = await fetch(`/api/books/search?q=${encodeURIComponent(q)}`);
      const data = await res.json();
      if (!res.ok || !data || data.error || !Array.isArray(data.results)) {
        document.getElementById('searchBanner').textContent = 'Unable to search books. Please try again.';
        return;
      }

            // SECURITY: Render search results using safe DOM methods.
      // User-controlled search terms are treated as text, not HTML.
      const banner = document.getElementById('searchBanner');
      const searchTerm = document.createElement('strong');

      searchTerm.textContent = String(data.query ?? '');

      banner.replaceChildren(
        document.createTextNode(
          `Showing ${data.results.length} result(s) for: `
        ),
        searchTerm
      );

      catalogueBooks = [...data.results];
      applyCatalogueFilters();
    }


async function handleLogin(e) {
  e.preventDefault();

  const email = document.getElementById('loginEmail').value;
  const password = document.getElementById('loginPassword').value;

  const res = await fetch('/api/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password })
  });

  const data = await res.json();

  if (!res.ok) {
    return alert(
      res.status === 401
        ? 'Invalid credentials.'
        : 'Unable to sign in. Please check your details.'
    );
  }

  await updateAuthUI();
  closeModals();
}


    async function handleRegister(e) {
      e.preventDefault();
      const payload = {
        name: document.getElementById('regName').value,
        email: document.getElementById('regEmail').value,
        password: document.getElementById('regPassword').value,
        address: document.getElementById('regAddress').value
      };
      const res = await fetch('/api/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok) return alert(
        res.status === 409
          ? 'Email is already registered.'
          : 'Unable to register. Please check your details.'
      );
      alert('Account created! You can now sign in.');
    }

    async function openReviews(bookId, title) {
      activeBookId = bookId;
      document.getElementById('reviewBookTitle').textContent = `Reviews: ${title}`;
      const res = await fetch(`/api/books/${bookId}/reviews`);
      if (!res.ok) throw new Error('Review request failed');

      const reviews = await res.json();

      if (!Array.isArray(reviews)) {
        throw new Error('Invalid review response');
      }
            // SECURITY: Render stored reviews using safe DOM methods.
      const reviewsList = document.getElementById('reviewsList');
      reviewsList.replaceChildren();

      if (reviews.length === 0) {
        const emptyMessage = document.createElement('p');
        emptyMessage.style.color = 'var(--muted)';
        emptyMessage.textContent = 'No reviews yet.';
        reviewsList.appendChild(emptyMessage);
      } else {
        reviews.forEach(review => {
          const reviewItem = document.createElement('div');
          reviewItem.className = 'review-item';

          const author = document.createElement('strong');
          author.textContent = review.author;

          const comment = document.createElement('p');
          comment.textContent = review.comment;

          reviewItem.append(author, comment);
          reviewsList.appendChild(reviewItem);
        });
      }

      document.getElementById('reviewsModal').classList.add('open');
    }

    async function submitReview(e) {
  e.preventDefault();

  const submitButton = e.currentTarget.querySelector(
    'button[type="submit"]'
  );

  if (!submitButton || submitButton.disabled) return;

  const bookId = activeBookId;
  const title = document.getElementById('reviewBookTitle')
    .textContent.replace('Reviews: ', '');

  const author =
    document.getElementById('revAuthor').value || 'Anonymous';

  const commentField = document.getElementById('revComment');
  const comment = commentField.value;

  submitButton.disabled = true;

  try {
    const response = await fetch(
      `/api/books/${bookId}/reviews`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ author, comment })
      }
    );

    if (!response.ok) {
      return alert(
        'Unable to submit your review. Please check your input and existing reviews.'
      );
    }

    if (response.status !== 201) {
      return alert(
        'Unable to confirm your review. Please check existing reviews before retrying.'
      );
    }

    if (activeBookId === bookId) {
      if (commentField.value === comment) {
        commentField.value = '';
      }

      if (document.getElementById('reviewsModal')
        .classList.contains('open')) {
        try {
          await refreshReviews(bookId, title);
        } catch {
          alert(
            'Your review was saved, but the review list could not be refreshed.'
          );
        }
      }
    }

  } catch {
    alert(
      'Unable to complete your review request. Please check your connection and existing reviews.'
    );
  } finally {
    submitButton.disabled = false;
  }
}

    function openBookDetails(bookId) {
  const book = books.find(
    b => Number(b.id) === Number(bookId)
  );

  if (!book) {
    alert('Book not found.');
    return;
  }

  document.getElementById('detailsTitle').textContent =
    book.title;

  document.getElementById('detailsAuthor').textContent =
    book.author;

  document.getElementById('detailsCategory').textContent =
    book.category;

  document.getElementById('detailsDescription').textContent =
    book.description;

  document.getElementById('detailsPrice').textContent =
    `£${Number(book.price).toFixed(2)}`;

  document.getElementById('detailsStock').textContent =
    Number(book.stock) > 0
      ? `In stock — ${Number(book.stock)} available`
      : 'Out of stock';

  document.getElementById('detailsCover').className =
    `book-cover cover-${Number(book.id) % 6}`;

  document.getElementById('detailsNumber').textContent =
    String(book.id).padStart(2, '0');

  const addButton =
    document.getElementById('detailsAdd');

  addButton.disabled = Number(book.stock) <= 0;

  addButton.onclick = () => {
    addToBasket(book.id);
    closeModals();
  };

  document.getElementById('detailsReviews').onclick =
    () => {
      closeModals();
      openReviews(book.id, book.title);
    };

  closeModals();

  document.getElementById('detailsModal')
    .classList.add('open');

  addButton.focus();
}
    function addToBasket(bookId) {
  const book = books.find(
    b => Number(b.id) === Number(bookId)
  );

  if (!book) return;

  const quantity = basket.filter(
    item => item.id === book.id
  ).length;

  if (quantity >= Number(book.stock)) {
    alert('No more copies available in stock.');
    return;
  }

  basket.push(book);
  updateBasketCount();
}

function updateBasketCount() {
  document.getElementById('basketCount').textContent =
    basket.length;
}

function increaseQuantity(bookId) {
  addToBasket(bookId);
  openBasket();
}

function decreaseQuantity(bookId) {
  const index = basket.findIndex(
    item => Number(item.id) === Number(bookId)
  );

  if (index !== -1) {
    basket.splice(index, 1);
  }

  updateBasketCount();
  openBasket();
}

function removeFromBasket(bookId) {
  basket = basket.filter(
    item => Number(item.id) !== Number(bookId)
  );

  updateBasketCount();
  openBasket();
}

function clearBasket() {
  basket = [];
  updateBasketCount();
  openBasket();
}
function openBasket() {
  const container =
    document.getElementById('basketItems');

  container.replaceChildren();

  if (!basket.length) {
    const empty = document.createElement('p');

    empty.className = 'empty-basket';
    empty.textContent = 'Your shopping basket is empty.';

    container.appendChild(empty);
  } else {
    const grouped = new Map();

    basket.forEach(book => {
      if (grouped.has(book.id)) {
        grouped.get(book.id).quantity += 1;
      } else {
        grouped.set(book.id, {
          book,
          quantity: 1
        });
      }
    });

    grouped.forEach(({ book, quantity }) => {
      const row = document.createElement('div');
      row.className = 'basket-row';

      const cover = document.createElement('div');
      cover.className =
        `basket-cover cover-${Number(book.id) % 6}`;
      cover.textContent = '◆';
      cover.setAttribute('aria-hidden', 'true');

      const info = document.createElement('div');
      info.className = 'basket-info';

      const title = document.createElement('h4');
      title.textContent = book.title;

      const author = document.createElement('p');
      author.textContent = book.author;

      const price = document.createElement('strong');
      price.textContent =
        `£${Number(book.price).toFixed(2)}`;

      const controls = document.createElement('div');
      controls.className = 'quantity-controls';

      const minus = document.createElement('button');
      minus.type = 'button';
      minus.className = 'secondary';
      minus.textContent = '−';
      minus.setAttribute(
        'aria-label',
        `Decrease quantity of ${book.title}`
      );
      minus.onclick = () => decreaseQuantity(book.id);

      const count = document.createElement('span');
      count.textContent = quantity;

      const plus = document.createElement('button');
      plus.type = 'button';
      plus.className = 'secondary';
      plus.textContent = '+';
      plus.disabled = quantity >= Number(book.stock);
      plus.setAttribute(
        'aria-label',
        `Increase quantity of ${book.title}`
      );
      plus.onclick = () => increaseQuantity(book.id);

      controls.append(minus, count, plus);
      info.append(title, author, price, controls);

      const actions = document.createElement('div');
      actions.className = 'basket-actions';

      const subtotal = document.createElement('strong');
      subtotal.textContent =
        `£${(Number(book.price) * quantity).toFixed(2)}`;

      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'remove-button';
      remove.textContent = 'Remove';
      remove.onclick = () => removeFromBasket(book.id);

      actions.append(subtotal, remove);
      row.append(cover, info, actions);
      container.appendChild(row);
    });

    const total = basket.reduce(
      (sum, book) => sum + Number(book.price),
      0
    );

    const summary = document.createElement('div');
    summary.className = 'basket-summary';

    const totalLabel = document.createElement('h3');
    totalLabel.textContent = 'Total';

    const totalPrice = document.createElement('strong');
    totalPrice.textContent = `£${total.toFixed(2)}`;

    summary.append(totalLabel, totalPrice);
    container.appendChild(summary);

    const clear = document.createElement('button');
    clear.type = 'button';
    clear.className = 'secondary';
    clear.textContent = 'Clear Basket';
    clear.onclick = clearBasket;

    container.appendChild(clear);
  }

  document.getElementById('basketModal')
    .classList.add('open');
}

async function checkout() {
  if (!basket.length) {
    return alert('Basket is empty');
  }

  const shipping_address = document
    .getElementById('checkoutAddress')
    .value.trim();

  if (!shipping_address || shipping_address.length > 250) {
    return alert('Please provide a valid shipping address (1–250 characters).');
  }

  const orderButton = document.querySelector('[data-click="checkout"]');
  if (!orderButton || orderButton.disabled) return;

  // Group basket items into [{ bookId, quantity }]
  const grouped = new Map();
  for (const item of basket) {
    const bookId = Number(item.id);
    grouped.set(bookId, (grouped.get(bookId) || 0) + 1);
  }
  const items = Array.from(grouped.entries()).map(([bookId, quantity]) => ({
    bookId,
    quantity
  }));

  orderButton.disabled = true;

  try {
    const response = await fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items, shipping_address })
    });

    const data = await response.json().catch(() => ({}));

    if (response.status === 401) {
      return alert('Please log in before placing an order.');
    }
    if (response.status === 403) {
      return alert('You are not authorised to place this order.');
    }
    if (response.status === 409) {
      return alert(data.error || 'Insufficient stock for one or more items.');
    }
    if (response.status === 400 || response.status === 422) {
      return alert(data.error || 'Invalid order details. Please check your information.');
    }
    if (response.status !== 201) {
      return alert('Unable to confirm your order. Please check your orders before trying again.');
    }

    basket = [];
    document.getElementById('basketCount').textContent = '0';
    await loadBooks(); // Refresh catalogue stock counts immediately
    closeModals();

    alert(`Order placed successfully! Server total: £${Number(data.total).toFixed(2)}`);
  } catch {
    alert('Unable to confirm your order. Check your connection and your orders before trying again.');
  } finally {
    orderButton.disabled = false;
  }
}

async function openOrders() {
  try {
    const response = await fetch('/api/orders');

    if (response.status === 401) {
      alert('Please log in to view your orders.');
      openAuthModal();
      return;
    }

    if (response.status === 403) {
      return alert('You are not authorised to view these orders.');
    }

    if (!response.ok) {
      return alert('Unable to load orders. Please try again later.');
    }

    const orders = await response.json();

    if (!Array.isArray(orders)) {
      return alert('An unexpected response was received.');
    }

    const list = document.getElementById('ordersList');
    list.replaceChildren();

    if (!orders.length) {
      list.textContent = 'No orders found.';
    } else {
      orders.forEach(order => {
        const item = document.createElement('div');
        item.className = 'review-item';

        const heading = document.createElement('strong');
        heading.textContent = `Order #${order.id}`;

        const details = document.createElement('p');
        details.textContent =
          `Items: ${order.items} | Address: ${order.shipping_address} | Status: ${order.status}`;

        item.append(heading, details);
        list.appendChild(item);
      });
    }

    document.getElementById('ordersModal').classList.add('open');

  } catch (error) {
    alert('Unable to load orders. Please check your connection.');
  }
}

    function openAuthModal() { document.getElementById('authModal').classList.add('open'); }
    function closeModals() {
  document.querySelectorAll('.modal-backdrop')
    .forEach(modal => modal.classList.remove('open'));
}

document.addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    closeModals();
  }
});

document.querySelectorAll('.modal-backdrop')
  .forEach(backdrop => {
    backdrop.addEventListener('click', event => {
      if (event.target === backdrop) {
        closeModals();
      }
    });
  });



// Safe handling of failed frontend API requests.
function safeUiAction(action, message) {
  return async function (...args) {
    try {
      return await action(...args);
    } catch (error) {
      alert(message);
    }
  };
}

loadBooks = safeUiAction(
  loadBooks,
  'Unable to load books. Please check your connection.'
);

handleSearch = safeUiAction(
  handleSearch,
  'Unable to search books. Please try again.'
);

const refreshReviews = openReviews;

openReviews = safeUiAction(
  openReviews,
  'Unable to load reviews. Please try again.'
);

handleLogin = safeUiAction(
  handleLogin,
  'Unable to sign in. Please check your connection.'
);

handleRegister = safeUiAction(
  handleRegister,
  'Unable to register. Please check your connection.'
);

logout = safeUiAction(
  logout,
  'Unable to log out. Please try again.'
);

// CSP-compatible event bindings
const clickActions = {
  openBasket,
  openOrders,
  openAuthModal,
  loadBooks,
  resetCatalogueFilters,
  closeModals,
  checkout
};

const submitActions = {
  handleSearch,
  handleLogin,
  handleRegister,
  submitReview
};

Object.entries(clickActions).forEach(([name, handler]) => {
  document.querySelectorAll(`[data-click="${name}"]`)
    .forEach(element => {
      element.onclick = () => handler();
    });
});

Object.entries(submitActions).forEach(([name, handler]) => {
  document.querySelectorAll(`[data-submit="${name}"]`)
    .forEach(element => {
      element.onsubmit = handler;
    });
});

document.querySelectorAll('[data-change="applyCatalogueFilters"]')
  .forEach(element => {
    element.onchange = applyCatalogueFilters;
  });

    updateAuthUI();
    loadBooks();
