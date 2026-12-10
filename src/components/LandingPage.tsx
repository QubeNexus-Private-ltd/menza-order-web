import React, { useMemo, useState } from 'react';
import { AlertCircle, ArrowRight, Camera, ChevronLeft, ChevronRight, QrCode, Sparkles, Star, UtensilsCrossed } from 'lucide-react';
import { demoRestaurants, type DemoRestaurant, type DietaryCategory } from './demoRestaurants';
import './landing.css';

export interface LandingPageProps {
  onOpenScanner: () => void;
  isInvalidRestaurant?: boolean;
}

const banners = [
  { eyebrow: 'A LITTLE MORE DELICIOUS', title: 'Good food.', accent: 'Great moments.', description: 'Your table is ready. Scan the restaurant’s QR code to explore the menu and order at your own pace.' },
  { eyebrow: 'DISCOVER SOMETHING NEW', title: 'More to explore.', accent: 'More to savour.', description: 'A little inspiration for your next meal. Restaurant discovery is coming to MenzaOrder.' },
];

function RestaurantCard({ restaurant }: { restaurant: DemoRestaurant }) {
  return <article className="restaurant-card">
    <div className={`restaurant-card-art ${restaurant.colour}`} aria-hidden="true"><UtensilsCrossed size={42} strokeWidth={1.2} /><span>MENZA / DISCOVER</span></div>
    <div className="restaurant-card-body">
      <div className="restaurant-card-title"><h3>{restaurant.name}</h3><span className="restaurant-rating"><Star size={13} fill="currentColor" aria-hidden="true" /> {restaurant.rating.toFixed(1)}</span></div>
      <p>{restaurant.cuisine}</p><span className="restaurant-reviews">{restaurant.reviews} sample reviews · Demo listing</span>
    </div>
  </article>;
}

function RestaurantSection({ title, subtitle, restaurants, children }: { title: string; subtitle: string; restaurants: DemoRestaurant[]; children?: React.ReactNode }) {
  if (!restaurants.length) return null;
  return <section className="restaurant-section"><div className="restaurant-section-heading"><div><h2>{title}<span>.</span></h2><p>{subtitle}</p></div></div><div className="restaurant-grid">{restaurants.map(restaurant => <RestaurantCard key={restaurant.id} restaurant={restaurant} />)}</div>{children}</section>;
}

export default function LandingPage({ onOpenScanner, isInvalidRestaurant = false }: LandingPageProps) {
  const [bannerIndex, setBannerIndex] = useState(0);
  const [visibleCount, setVisibleCount] = useState(5);
  const banner = banners[bannerIndex];
  const rated = useMemo(() => [...demoRestaurants].sort((a, b) => b.rating - a.rating).slice(0, 5), []);
  const categories = useMemo(() => {
    const groups: Record<DietaryCategory, DemoRestaurant[]> = { veg: [], mixed: [], nonveg: [] };
    demoRestaurants.forEach(restaurant => groups[restaurant.category].push(restaurant));
    return groups;
  }, []);
  return <div className="discovery-page">
    <header className="discovery-header"><div className="discovery-container discovery-header-inner">
      <a className="discovery-brand" href="/" aria-label="MenzaOrder home"><span className="discovery-brand-icon"><UtensilsCrossed size={20} aria-hidden="true" /></span><span>Menza<span>Order</span></span></a>
      <button className="discovery-header-action" type="button" onClick={onOpenScanner}><QrCode size={17} aria-hidden="true" /> <span>Scan a QR code</span></button>
    </div></header>
    <main className="discovery-container discovery-main">
      {isInvalidRestaurant && <div className="discovery-alert" role="alert"><AlertCircle size={19} aria-hidden="true" /><p><strong>Invalid or expired menu link.</strong> Scan the QR code at your table or counter to open the menu.</p></div>}
      <section className="discovery-hero" aria-label="Menza highlights">
        <div className="discovery-hero-copy"><span className="discovery-eyebrow"><Sparkles size={15} aria-hidden="true" /> {banner.eyebrow}</span>
          <h1>{banner.title}<br /><em>{banner.accent}</em></h1><p>{banner.description}</p>
          <button className="discovery-primary" type="button" onClick={onOpenScanner}><Camera size={19} aria-hidden="true" /> Scan to order <ArrowRight size={18} aria-hidden="true" /></button>
          <span className="discovery-hero-note">At a restaurant? Look for a QR code at your table or counter.</span>
          <div className="banner-controls" aria-label="Banner controls"><button type="button" aria-label="Previous banner" onClick={() => setBannerIndex((bannerIndex + banners.length - 1) % banners.length)}><ChevronLeft size={18} /></button>{banners.map((_, index) => <button key={index} type="button" className={`banner-dot ${index === bannerIndex ? 'active' : ''}`} aria-label={`Show banner ${index + 1}`} aria-current={index === bannerIndex ? 'true' : undefined} onClick={() => setBannerIndex(index)}><span /></button>)}<button type="button" aria-label="Next banner" onClick={() => setBannerIndex((bannerIndex + 1) % banners.length)}><ChevronRight size={18} /></button></div>
        </div>
        <div className="discovery-art" aria-hidden="true"><div className="discovery-art-ring discovery-art-ring-one" /><div className="discovery-art-ring discovery-art-ring-two" /><div className="discovery-art-card"><div className="discovery-art-card-top"><span /><span /><span /></div><div className="discovery-art-qr"><QrCode size={74} strokeWidth={1.25} /></div><div className="discovery-art-line" /><div className="discovery-art-line short" /></div><div className="discovery-art-caption"><span>01 / SCAN</span><strong>Your menu awaits.</strong></div></div>
      </section>
      <div className="demo-notice"><strong>Discovery preview</strong><span>These are sample restaurants, ratings and categories for illustration. They are not live listings and cannot be ordered from.</span></div>
      <RestaurantSection title="Nearby restaurants" subtitle="Sample places for illustration; location is not used." restaurants={demoRestaurants.slice(0, visibleCount)}>{visibleCount < demoRestaurants.length && <div className="show-more-wrap"><button className="show-more" type="button" onClick={() => setVisibleCount(count => count + 3)}>Show more <ArrowRight size={16} aria-hidden="true" /></button></div>}</RestaurantSection>
      <RestaurantSection title="Top-rated restaurants" subtitle="A taste of what’s to come, using sample ratings." restaurants={rated} />
      <RestaurantSection title="Pure veg restaurants" subtitle="Sample vegetarian picks." restaurants={categories.veg} />
      <RestaurantSection title="Veg & non-veg restaurants" subtitle="Sample restaurants with something for everyone." restaurants={categories.mixed} />
      <RestaurantSection title="Pure non-veg restaurants" subtitle="Sample non-vegetarian picks." restaurants={categories.nonveg} />
    </main>
    <footer className="discovery-footer"><div className="discovery-container"><span>© {new Date().getFullYear()} MenzaOrder</span><span>Good food brings us together.</span></div></footer>
  </div>;
}
