export default function TopNav() {
  return (
    <nav className="top-nav" aria-label="Primary">
      <a className="top-nav-brand" href="#">
        <span className="top-nav-dot" aria-hidden="true" />
        <span className="top-nav-brand-text">Loravo</span>
      </a>
      <ul className="top-nav-links">
        <li>
          <a href="#">Philosophy</a>
        </li>
        <li>
          <a href="#">Product</a>
        </li>
        <li>
          <a href="#">Intelligence</a>
        </li>
        <li>
          <a href="#">Access</a>
        </li>
      </ul>
      <button type="button" className="top-nav-cta">
        Join
      </button>
    </nav>
  )
}
