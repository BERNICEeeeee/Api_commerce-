import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, jsonBody } from './api.js';

const formatPrice = (price) => new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'EUR'
}).format(Number(price) || 0);

function Mark({ small = false }) {
  return (
    <span className={`brand-mark${small ? ' brand-mark-small' : ''}`} aria-hidden="true">
      M<span>.</span>
    </span>
  );
}

function Icon({ name }) {
  const paths = {
    search: <><circle cx="11" cy="11" r="7" /><path d="m16 16 4 4" /></>,
    bag: <><path d="M5 8h14l-1 13H6L5 8Z" /><path d="M9 9V6a3 3 0 0 1 6 0v3" /></>,
    user: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
    arrow: <><path d="M5 12h14" /><path d="m13 6 6 6-6 6" /></>,
    plus: <><path d="M12 5v14" /><path d="M5 12h14" /></>,
    close: <><path d="m18 6-12 12" /><path d="m6 6 12 12" /></>,
    trash: <><path d="M3 6h18" /><path d="M8 6V4h8v2" /><path d="m19 6-1 14H6L5 6" /><path d="M10 11v5M14 11v5" /></>
  };
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths[name]}
    </svg>
  );
}

function Header({ user, cartCount, onCart, onAccount, onHome }) {
  return (
    <header className="site-header">
      <button className="brand-button" onClick={onHome} aria-label="Retour à l’accueil">
        <Mark />
        <span className="brand-name">maison<span>.</span></span>
      </button>
      <nav className="desktop-nav" aria-label="Navigation principale">
        <a href="#collection">La collection</a>
        <a href="#story">Notre histoire</a>
      </nav>
      <div className="header-actions">
        <button className="icon-button account-button" onClick={onAccount} aria-label={user ? 'Mon compte' : 'Se connecter'}>
          <Icon name="user" />
          <span className="account-label">{user ? user.name : 'Connexion'}</span>
        </button>
        <button className="icon-button bag-button" onClick={onCart} aria-label={`Ouvrir le panier, ${cartCount} article(s)`}>
          <Icon name="bag" />
          <span className="bag-count">{cartCount}</span>
        </button>
      </div>
    </header>
  );
}

function ProductCard({ product, index, onAdd, isSignedIn }) {
  const accent = ['sand', 'sage', 'clay', 'blue'][index % 4];
  return (
    <article className="product-card">
      <div className={`product-art art-${accent}`}>
        <span className="product-number">N° {String(index + 1).padStart(2, '0')}</span>
        <div className="art-shape" aria-hidden="true">
          <span />
          <i />
        </div>
        <span className="art-caption">objet choisi<br />avec intention</span>
      </div>
      <div className="product-info">
        <div>
          <p className="product-category">{product.vendeur?.name || 'La sélection maison'}</p>
          <h3>{product.name}</h3>
          <p className="product-description">{product.description || 'Une pièce pensée pour durer, fabriquée avec soin.'}</p>
        </div>
        <div className="product-bottom">
          <span className="product-price">{formatPrice(product.price)}</span>
          <button className="add-button" onClick={() => onAdd(product)} disabled={product.stock <= 0}
            aria-label={`Ajouter ${product.name} au panier`}>
            {product.stock <= 0 ? 'Épuisé' : isSignedIn ? <Icon name="plus" /> : <Icon name="arrow" />}
          </button>
        </div>
      </div>
    </article>
  );
}

function AuthPanel({ mode, onMode, onSubmit, onClose, busy, error }) {
  const isRegister = mode === 'register';
  return (
    <div className="modal-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section className="auth-panel" role="dialog" aria-modal="true" aria-labelledby="auth-title">
        <button className="modal-close" onClick={onClose} aria-label="Fermer"><Icon name="close" /></button>
        <Mark small />
        <p className="eyebrow">{isRegister ? 'BIENVENUE CHEZ MAISON' : 'HEUREUX DE VOUS REVOIR'}</p>
        <h2 id="auth-title">{isRegister ? 'Créer un compte' : 'Se connecter'}</h2>
        <p className="auth-intro">Retrouvez vos essentiels préférés et suivez votre sélection.</p>
        {error && <div className="alert auth-alert" role="alert">{error}</div>}
        <form className="auth-form" onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          onSubmit({
            name: form.get('name'),
            email: form.get('email'),
            password: form.get('password')
          });
        }}>
          {isRegister && <label>Votre nom<input name="name" autoComplete="name" required maxLength="80" /></label>}
          <label>Adresse e-mail<input name="email" type="email" autoComplete="email" required maxLength="254" /></label>
          <label>Mot de passe<input name="password" type="password" autoComplete={isRegister ? 'new-password' : 'current-password'}
            required minLength={isRegister ? 12 : 1} maxLength="72" /></label>
          {isRegister && <p className="field-note">12 caractères minimum.</p>}
          <button className="primary-button auth-submit" disabled={busy}>
            {busy ? 'Un instant…' : isRegister ? 'Créer mon compte' : 'Entrer dans la boutique'}
            {!busy && <Icon name="arrow" />}
          </button>
        </form>
        <p className="auth-switch">
          {isRegister ? 'Vous avez déjà un compte ?' : 'Pas encore de compte ?'}
          <button onClick={() => onMode(isRegister ? 'login' : 'register')}>
            {isRegister ? 'Se connecter' : 'Créer un compte'}
          </button>
        </p>
      </section>
    </div>
  );
}

function CartPanel({ cart, isSignedIn, products, busy, onClose, onQuantity, onRemove, onLogin }) {
  const items = cart?.items || [];
  const total = items.reduce((sum, item) => sum + Number(item.price) * item.quantity, 0);
  return (
    <div className="drawer-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <aside className="cart-drawer" aria-label="Votre panier">
        <div className="drawer-heading">
          <div><p className="eyebrow">VOTRE SÉLECTION</p><h2>Le panier <span>({items.length})</span></h2></div>
          <button className="modal-close" onClick={onClose} aria-label="Fermer le panier"><Icon name="close" /></button>
        </div>
        {!isSignedIn && <div className="empty-cart">
          <div className="empty-bag"><Icon name="bag" /></div>
          <h3>Un petit quelque chose vous attend.</h3>
          <p>Connectez-vous pour retrouver votre panier et votre sélection.</p>
          <button className="text-button" onClick={onLogin}>Se connecter <Icon name="arrow" /></button>
        </div>}
        {isSignedIn && items.length === 0 && <div className="empty-cart">
          <div className="empty-bag"><Icon name="bag" /></div>
          <h3>Votre panier est encore vide.</h3>
          <p>Les belles choses prennent parfois un peu de temps.</p>
          <button className="text-button" onClick={onClose}>Découvrir la collection <Icon name="arrow" /></button>
        </div>}
        {items.length > 0 && <>
          <div className="cart-items">
            {items.map((item) => {
              const product = products.find((candidate) => candidate.id === item.productId);
              return (
                <article className="cart-item" key={item.id}>
                  <div className={`cart-item-art art-${['sand', 'sage', 'clay', 'blue'][item.productId % 4]}`}><Mark small /></div>
                  <div className="cart-item-info">
                    <h3>{product?.name || `Article #${item.productId}`}</h3>
                    <p>{formatPrice(item.price)}</p>
                    <div className="quantity-control">
                      <button onClick={() => onQuantity(item, item.quantity - 1)} disabled={busy || item.quantity <= 1} aria-label="Réduire la quantité">−</button>
                      <span>{item.quantity}</span>
                      <button onClick={() => onQuantity(item, item.quantity + 1)} disabled={busy} aria-label="Augmenter la quantité">+</button>
                    </div>
                  </div>
                  <button className="remove-button" onClick={() => onRemove(item)} disabled={busy}
                    aria-label={`Retirer ${product?.name || 'l’article'} du panier`}><Icon name="trash" /></button>
                </article>
              );
            })}
          </div>
          <div className="cart-summary">
            <div className="subtotal"><span>Sous-total</span><strong>{formatPrice(total)}</strong></div>
            <p>Livraison calculée à l’étape suivante.</p>
            <button className="primary-button" disabled>Finaliser ma commande <Icon name="arrow" /></button>
            <span className="checkout-note">Paiement bientôt disponible</span>
          </div>
        </>}
      </aside>
    </div>
  );
}

function App() {
  const [products, setProducts] = useState([]);
  const [user, setUser] = useState(null);
  const [cart, setCart] = useState(null);
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [modal, setModal] = useState(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadProducts = useCallback(async (term = '') => {
    const path = term
      ? `/produits/recherche?q=${encodeURIComponent(term)}`
      : '/produits/catalogue';
    const response = await api(path);
    setProducts(response.produits || []);
  }, []);

  const loadCart = useCallback(async (isSignedIn) => {
    if (!isSignedIn) {
      setCart(null);
      return;
    }
    const response = await api('/panier');
    setCart(response.panier);
  }, []);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      await loadProducts(search);
      try {
        const response = await api('/users/me');
        setUser(response.user);
        await loadCart(true);
      } catch (requestError) {
        if (/401|session|token|authentification/i.test(requestError.message)) {
          setUser(null);
          setCart(null);
        } else {
          throw requestError;
        }
      }
    } catch (requestError) {
      setError(requestError.message || 'Impossible de joindre la boutique.');
    } finally {
      setLoading(false);
    }
  }, [loadCart, loadProducts, search]);

  useEffect(() => { refresh(); }, [refresh]);

  const cartCount = useMemo(
    () => (cart?.items || []).reduce((sum, item) => sum + item.quantity, 0),
    [cart]
  );

  const submitAuth = async (form) => {
    setBusy(true);
    setError('');
    try {
      const path = modal === 'register' ? '/auth/register' : '/auth/login';
      const response = await api(path, {
        method: 'POST',
        body: jsonBody(form)
      });
      setUser(response.user);
      await loadCart(true);
      setModal(null);
      setNotice(modal === 'register' ? 'Votre compte est prêt. Bienvenue !' : 'Ravi de vous revoir.');
    } catch (requestError) {
      setError(requestError.message || 'La connexion a échoué.');
    } finally {
      setBusy(false);
    }
  };

  const addToCart = async (product) => {
    if (!user) {
      setModal('login');
      setNotice('Connectez-vous pour ajouter un article à votre panier.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await api(`/panier/ajouter/${product.id}`, {
        method: 'POST',
        body: jsonBody({ quantity: 1 })
      });
      await loadCart(true);
      setNotice(`${product.name} ajouté à votre panier.`);
    } catch (requestError) {
      setError(requestError.message || 'Impossible d’ajouter cet article.');
    } finally {
      setBusy(false);
    }
  };

  const changeQuantity = async (item, quantity) => {
    if (quantity < 1) return;
    setBusy(true);
    setError('');
    try {
      await api(`/panier/modifier/${item.id}`, {
        method: 'PATCH',
        body: jsonBody({ quantity })
      });
      await loadCart(true);
    } catch (requestError) {
      setError(requestError.message || 'Impossible de modifier la quantité.');
    } finally {
      setBusy(false);
    }
  };

  const removeItem = async (item) => {
    setBusy(true);
    setError('');
    try {
      await api(`/panier/delete/${item.id}`, { method: 'DELETE' });
      await loadCart(true);
    } catch (requestError) {
      setError(requestError.message || 'Impossible de supprimer cet article.');
    } finally {
      setBusy(false);
    }
  };

  const logout = async () => {
    setBusy(true);
    setError('');
    try {
      await api('/auth/disconnect', { method: 'POST' });
      setUser(null);
      setCart(null);
      setModal(null);
      setCartOpen(false);
      setNotice('Vous êtes maintenant déconnecté.');
    } catch (requestError) {
      setError(requestError.message || 'La déconnexion a échoué.');
    } finally {
      setBusy(false);
    }
  };

  const doSearch = async (event) => {
    event.preventDefault();
    const nextSearch = query.trim();
    setSearch(nextSearch);
    setLoading(true);
    setError('');
    try {
      await loadProducts(nextSearch);
    } catch (requestError) {
      setError(requestError.message || 'La recherche a échoué.');
    } finally {
      setLoading(false);
    }
  };

  const openAccount = () => {
    if (user) setModal('account');
    else setModal('login');
  };

  return (
    <div className="app-shell">
      <div className="announcement"><span>La beauté des choses simples</span><span className="announcement-dot">✳</span><span>Livraison offerte dès 80 €</span></div>
      <Header user={user} cartCount={cartCount} onCart={() => setCartOpen(true)}
        onAccount={openAccount} onHome={() => window.scrollTo({ top: 0, behavior: 'smooth' })} />

      <main>
        <section className="hero">
          <div className="hero-copy">
            <p className="eyebrow"><span className="eyebrow-line" />OBJETS DU QUOTIDIEN, AUTREMENT</p>
            <h1>Moins, mais<br /><em>mieux.</em></h1>
            <p className="hero-description">Des pièces choisies avec soin, créées pour traverser le temps et trouver leur place chez vous.</p>
            <a className="hero-link" href="#collection">Explorer la collection <Icon name="arrow" /></a>
            <div className="hero-footnote"><span>01 — 04</span><span className="hero-progress"><i /></span><span>LA SÉLECTION</span></div>
          </div>
          <div className="hero-visual">
            <div className="hero-sun" />
            <div className="hero-vase"><span /></div>
            <div className="hero-orbit orbit-one" />
            <div className="hero-orbit orbit-two" />
            <div className="hero-plant"><i /><i /><i /><i /><span /></div>
            <div className="hero-stone stone-one" />
            <div className="hero-stone stone-two" />
            <div className="visual-label"><span>MATIÈRES NATURELLES</span><i /></div>
            <div className="visual-side-note">SÉLECTION N° 01 <span>—</span> 2026</div>
          </div>
        </section>

        <section className="benefits" aria-label="Nos engagements">
          <div><span className="benefit-symbol">✳</span><p><strong>Choisi avec soin</strong><small>Des objets qui ont une histoire</small></p></div>
          <div><span className="benefit-symbol">↗</span><p><strong>Fait pour durer</strong><small>La qualité avant la quantité</small></p></div>
          <div><span className="benefit-symbol">⌂</span><p><strong>Petits créateurs</strong><small>Des talents près de chez vous</small></p></div>
        </section>

        <section className="collection section-wrap" id="collection">
          <div className="section-heading">
            <div>
              <p className="eyebrow"><span className="eyebrow-line" />LA BOUTIQUE</p>
              <h2>La sélection <em>du moment</em></h2>
            </div>
            <p className="section-aside">Des essentiels bien pensés,<br />pour une maison qui vous ressemble.</p>
          </div>
          <div className="collection-toolbar">
            <span>{products.length} {products.length > 1 ? 'objets sélectionnés' : 'objet sélectionné'}</span>
            <form className="search-form" onSubmit={doSearch}>
              <Icon name="search" />
              <input aria-label="Rechercher un produit" placeholder="Une idée en tête ?" value={query}
                onChange={(event) => setQuery(event.target.value)} />
              {query && <button type="button" onClick={async () => {
                setQuery('');
                setSearch('');
                setLoading(true);
                setError('');
                try {
                  await loadProducts('');
                } catch (requestError) {
                  setError(requestError.message || 'Impossible de charger la collection.');
                } finally {
                  setLoading(false);
                }
              }}>Effacer</button>}
            </form>
          </div>
          {error && <div className="alert" role="alert">{error}<button onClick={() => setError('')} aria-label="Fermer">×</button></div>}
          {notice && <div className="notice" role="status">{notice}<button onClick={() => setNotice('')} aria-label="Fermer">×</button></div>}
          {loading && products.length === 0 && <div className="loading-state"><span className="loader" />La sélection arrive…</div>}
          {!loading && products.length === 0 && <div className="no-products">
            <span>✳</span><h3>{search ? 'Rien par ici pour le moment.' : 'La boutique se prépare.'}</h3>
            <p>{search ? 'Essayez un autre mot-clé.' : 'Revenez bientôt découvrir nos premières pièces.'}</p>
            {search && <button className="text-button" onClick={() => { setQuery(''); setSearch(''); }}>Voir toute la collection</button>}
          </div>}
          {products.length > 0 && <div className="product-grid">
            {products.map((product, index) => <ProductCard key={product.id} product={product}
              index={index} onAdd={addToCart} isSignedIn={Boolean(user)} />)}
          </div>}
        </section>

        <section className="story" id="story">
          <div className="story-art">
            <div className="story-sun" />
            <div className="story-circle"><span>prendre<br />le temps</span></div>
            <div className="story-stem"><i /><i /><i /><span /></div>
            <span className="story-art-caption">LE BEAU SE CACHE<br />DANS LES DÉTAILS</span>
          </div>
          <div className="story-copy">
            <p className="eyebrow"><span className="eyebrow-line" />UNE AUTRE IDÉE DU QUOTIDIEN</p>
            <h2>Habiter mieux.<br /><em>Consommer juste.</em></h2>
            <p>Maison est née d’une idée simple : s’entourer de moins d’objets, mais de ceux qui comptent vraiment. Nous mettons en lumière les créateurs et les matières qui donnent du sens à chaque geste.</p>
            <a className="hero-link" href="#collection">Trouver votre essentiel <Icon name="arrow" /></a>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="footer-main">
          <div className="footer-brand"><Mark /><span className="brand-name">maison<span>.</span></span><p>Le beau, simplement.</p></div>
          <div className="footer-links"><a href="#collection">La boutique</a><a href="#story">Notre histoire</a><a href="/docs" target="_blank" rel="noreferrer">Documentation API</a></div>
          <button className="footer-account" onClick={openAccount}><Icon name="user" />{user ? 'Mon compte' : 'Se connecter'}</button>
        </div>
        <div className="footer-bottom"><span>© 2026 MAISON — OBJETS CHOISIS AVEC SOIN</span><span>FAIT POUR DURER <i>✳</i></span></div>
      </footer>

      {modal === 'login' || modal === 'register'
        ? <AuthPanel mode={modal} onMode={(mode) => { setError(''); setModal(mode); }}
          onSubmit={submitAuth} onClose={() => setModal(null)} busy={busy} error={error} />
        : null}
      {modal === 'account' && user && <div className="modal-backdrop" onMouseDown={(event) => {
        if (event.target === event.currentTarget) setModal(null);
      }}>
        <section className="account-panel" role="dialog" aria-modal="true" aria-labelledby="account-title">
          <button className="modal-close" onClick={() => setModal(null)} aria-label="Fermer"><Icon name="close" /></button>
          <Mark small /><p className="eyebrow">VOTRE ESPACE</p>
          <h2 id="account-title">Bonjour, {user.name}.</h2>
          <p className="account-email">{user.email}</p>
          <span className="role-pill">{user.role === 'admin' ? 'Administrateur' : 'Membre maison'}</span>
          <button className="primary-button logout-button" onClick={logout} disabled={busy}>
            {busy ? 'Déconnexion…' : 'Se déconnecter'} <Icon name="arrow" />
          </button>
        </section>
      </div>}
      {cartOpen && <CartPanel cart={cart} isSignedIn={Boolean(user)} products={products} busy={busy} onClose={() => setCartOpen(false)}
        onQuantity={changeQuantity} onRemove={removeItem}
        onLogin={() => { setCartOpen(false); setModal('login'); }} />}
    </div>
  );
}

export default App;
