import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';

export default function NotFound() {
  return (
    <main className="page">
      <div className="emptyState notFound">
        <Compass size={56} />
        <span className="eyebrow dark">Error 404</span>
        <h2>This page took a wrong turn</h2>
        <p>The address may be mistyped, or the page was moved.</p>
        <div className="heroActions">
          <Link className="goldBtn" to="/">
            Back to home
          </Link>
          <Link className="outlineBtn darkOutline" to="/tours">
            Explore tours
          </Link>
        </div>
      </div>
    </main>
  );
}
