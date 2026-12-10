import React from 'react';
import { AlertCircle, ArrowDown, ArrowRight, Camera, MapPin, QrCode, Sparkles, UtensilsCrossed } from 'lucide-react';
import './landing.css';

export interface LandingPageProps {
  onOpenScanner: () => void;
  isInvalidRestaurant?: boolean;
}

export default function LandingPage({ onOpenScanner, isInvalidRestaurant = false }: LandingPageProps) {
  return (
    <div className="discovery-page">
      <header className="discovery-header">
        <div className="discovery-container discovery-header-inner">
          <a className="discovery-brand" href="/" aria-label="MenzaOrder home">
            <span className="discovery-brand-icon"><UtensilsCrossed size={20} aria-hidden="true" /></span>
            <span>Menza<span>Order</span></span>
          </a>
          <button className="discovery-header-action" type="button" onClick={onOpenScanner}>
            <QrCode size={17} aria-hidden="true" /> <span>Scan a QR code</span>
          </button>
        </div>
      </header>

      <main className="discovery-container discovery-main">
        {isInvalidRestaurant && (
          <div className="discovery-alert" role="alert">
            <AlertCircle size={19} aria-hidden="true" />
            <p><strong>Invalid or expired menu link.</strong> Scan the QR code at your table or counter to open the menu.</p>
          </div>
        )}

        <section className="discovery-hero" aria-labelledby="discovery-title">
          <div className="discovery-hero-copy">
            <span className="discovery-eyebrow"><Sparkles size={15} aria-hidden="true" /> A LITTLE MORE DELICIOUS</span>
            <h1 id="discovery-title">Good food.<br /><em>Great moments.</em></h1>
            <p>Your table is ready. Scan the restaurant’s QR code to explore the menu and order at your own pace.</p>
            <button className="discovery-primary" type="button" onClick={onOpenScanner}>
              <Camera size={19} aria-hidden="true" /> Scan to order <ArrowRight size={18} aria-hidden="true" />
            </button>
            <span className="discovery-hero-note">At a restaurant? Look for a QR code at your table or counter.</span>
          </div>
          <div className="discovery-art" aria-hidden="true">
            <div className="discovery-art-ring discovery-art-ring-one" />
            <div className="discovery-art-ring discovery-art-ring-two" />
            <div className="discovery-art-card">
              <div className="discovery-art-card-top"><span /><span /><span /></div>
              <div className="discovery-art-qr"><QrCode size={74} strokeWidth={1.25} /></div>
              <div className="discovery-art-line" /><div className="discovery-art-line short" />
            </div>
            <div className="discovery-art-caption"><span>01 / SCAN</span><strong>Your menu awaits.</strong></div>
          </div>
        </section>

        <section className="discovery-nearby" aria-labelledby="nearby-title">
          <div className="discovery-section-heading">
            <div>
              <span className="discovery-kicker">FIND YOUR NEXT FAVOURITE</span>
              <h2 id="nearby-title">Nearby restaurants<span>.</span></h2>
              <p>Discover places to enjoy your next meal.</p>
            </div>
            <MapPin className="discovery-heading-icon" size={25} aria-hidden="true" />
          </div>
          <div className="discovery-empty">
            <div className="discovery-empty-icon"><MapPin size={24} aria-hidden="true" /></div>
            <div>
              <h3>Restaurant discovery is coming soon</h3>
              <p>In the meantime, scan a restaurant’s QR code to see its menu and place an order.</p>
              <button type="button" onClick={onOpenScanner}>Scan a QR code <ArrowRight size={16} aria-hidden="true" /></button>
            </div>
          </div>
        </section>

        <div className="discovery-bottom-note"><ArrowDown size={15} aria-hidden="true" /> Made for moments around the table</div>
      </main>
      <footer className="discovery-footer"><div className="discovery-container"><span>© {new Date().getFullYear()} MenzaOrder</span><span>Good food brings us together.</span></div></footer>
    </div>
  );
}
