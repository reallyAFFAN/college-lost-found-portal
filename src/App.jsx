import { useEffect, useState } from "react";

const tags = ["Wallet", "Documents", "Cash", "Keys", "ID Card", "Electronics"];

function App() {
  const [user, setUser] = useState(
    JSON.parse(localStorage.getItem("lostFoundUser") || "null")
  );
  const [token, setToken] = useState(localStorage.getItem("lostFoundToken") || "");
  const [authMode, setAuthMode] = useState("login");
  const [authName, setAuthName] = useState("");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authMessage, setAuthMessage] = useState("");

  const [page, setPage] = useState("home");
  const [selectedTags, setSelectedTags] = useState([]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [location, setLocation] = useState("");
  const [photo, setPhoto] = useState(null);
  const [message, setMessage] = useState("");
  const [items, setItems] = useState([]);
  const [search, setSearch] = useState("");
  const [contactItem, setContactItem] = useState(null);

  async function loadItems() {
    const response = await fetch("http://localhost:4000/api/items");
    const data = await response.json();
    setItems(data);
  }

  useEffect(() => {
    if (user && page === "lost") {
      loadItems();
    }
  }, [user, page]);

  async function handleAuth(event) {
    event.preventDefault();
    setAuthMessage("");

    const endpoint =
      authMode === "signup"
        ? "http://localhost:4000/api/auth/signup"
        : "http://localhost:4000/api/auth/login";

    const body =
      authMode === "signup"
        ? { name: authName, email: authEmail, password: authPassword }
        : { email: authEmail, password: authPassword };

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error);
      }

      localStorage.setItem("lostFoundToken", data.token);
      localStorage.setItem("lostFoundUser", JSON.stringify(data.user));
      setToken(data.token);
      setUser(data.user);
    } catch (error) {
      setAuthMessage(error.message);
    }
  }

  function logout() {
    localStorage.removeItem("lostFoundToken");
    localStorage.removeItem("lostFoundUser");
    setUser(null);
    setToken("");
    setPage("home");
  }

  function toggleTag(tag) {
    setSelectedTags((currentTags) =>
      currentTags.includes(tag)
        ? currentTags.filter((item) => item !== tag)
        : [...currentTags, tag]
    );
  }

  async function submitFoundItem(event) {
    event.preventDefault();
    setMessage("Uploading item...");

    const formData = new FormData();
    formData.append("title", title);
    formData.append("description", description);
    formData.append("location", location);
    formData.append("tags", JSON.stringify(selectedTags));

    if (photo) {
      formData.append("photo", photo);
    }

    try {
      const response = await fetch("http://localhost:4000/api/items", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Could not post the item.");
      }

      setMessage("Item posted successfully! It is now searchable.");
      setTitle("");
      setDescription("");
      setLocation("");
      setPhoto(null);
      setSelectedTags([]);
    } catch (error) {
      setMessage(`Error: ${error.message}`);
    }
  }

  const matchingItems = items.filter((item) => {
    const text = [item.title, item.description, item.location, ...(item.tags || [])]
      .join(" ")
      .toLowerCase();

    return text.includes(search.toLowerCase());
  });

  if (!user) {
    const signingUp = authMode === "signup";

    return (
      <main className="login-page">
        <section className="login-card">
          <span className="logo">🔎</span>
          <h1>Campus Lost & Found</h1>
          <p>{signingUp ? "Create your student account." : "Log in to report or search for items."}</p>

          <form onSubmit={handleAuth}>
            {signingUp && (
              <input
                required
                value={authName}
                onChange={(event) => setAuthName(event.target.value)}
                placeholder="Your name"
              />
            )}

            <input
              required
              type="email"
              value={authEmail}
              onChange={(event) => setAuthEmail(event.target.value)}
              placeholder="College email address"
            />

            <input
              required
              type="password"
              minLength="6"
              value={authPassword}
              onChange={(event) => setAuthPassword(event.target.value)}
              placeholder="Password (at least 6 characters)"
            />

            <button className="primary-button">
              {signingUp ? "Create account" : "Log in"}
            </button>
          </form>

          {authMessage && <p className="message">{authMessage}</p>}

          <button
            className="back-button"
            onClick={() => {
              setAuthMode(signingUp ? "login" : "signup");
              setAuthMessage("");
            }}
          >
            {signingUp ? "Already have an account? Log in" : "New here? Create an account"}
          </button>
        </section>
      </main>
    );
  }

  return (
    <main className="app-page">
      <header>
        <div className="brand">🔎 Campus Lost & Found</div>
        <div>
          Hello, {user.name}!{" "}
          <button className="text-button" onClick={logout}>Log out</button>
        </div>
      </header>

      {page === "home" && (
        <section className="home-content">
          <h1>What would you like to do?</h1>
          <p>Report an item you found, or look for something you lost.</p>

          <div className="choice-grid">
            <button className="choice-card found" onClick={() => setPage("found")}>
              <span>📦</span>
              <h2>I Found an Item</h2>
              <p>Upload its photo and add helpful tags.</p>
            </button>

            <button className="choice-card lost" onClick={() => setPage("lost")}>
              <span>🔍</span>
              <h2>I Lost an Item</h2>
              <p>Search recent items reported by others.</p>
            </button>
          </div>
        </section>
      )}

      {page === "found" && (
        <section className="form-card">
          <button className="back-button" onClick={() => setPage("home")}>← Back</button>
          <h1>Report a Found Item</h1>

          <form onSubmit={submitFoundItem}>
            <label>Item name</label>
            <input required value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Example: Brown leather wallet" />

            <label>Description</label>
            <textarea value={description} onChange={(event) => setDescription(event.target.value)} placeholder="What does it look like?" />

            <label>Where did you find it?</label>
            <input required value={location} onChange={(event) => setLocation(event.target.value)} placeholder="Example: Library, second floor" />

            <label>Photo</label>
            <input type="file" accept="image/*" onChange={(event) => setPhoto(event.target.files[0])} />

            <label>Tags</label>
            <div className="tags">
              {tags.map((tag) => (
                <button type="button" key={tag} className={selectedTags.includes(tag) ? "tag selected" : "tag"} onClick={() => toggleTag(tag)}>
                  {tag}
                </button>
              ))}
            </div>

            <button className="primary-button">Post Found Item</button>
          </form>

          {message && <p className="message">{message}</p>}
        </section>
      )}

      {page === "lost" && (
        <section className="form-card">
          <button className="back-button" onClick={() => setPage("home")}>← Back</button>
          <h1>Search for Your Item</h1>
          <p>Search by item name, tag, or location.</p>

          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Try wallet, keys, library..." />

          <h2>Recent found items</h2>

          <div className="items-list">
            {matchingItems.length === 0 ? (
              <div className="empty-state">No matching items found yet.</div>
            ) : (
              matchingItems.map((item) => (
                <article className="item-card" key={item.id}>
                  {item.image_url ? (
                    <img className="item-image" src={item.image_url} alt={item.title} />
                  ) : (
                    <div className="item-image-placeholder">📦</div>
                  )}

                  <div className="item-details">
                    <h3>{item.title}</h3>
                    <p>{item.description || "No description provided."}</p>
                    <p><strong>Found at:</strong> {item.location || "Location not provided"}</p>

                    <div className="tags">
                      {(item.tags || []).map((tag) => (
                        <span className="tag" key={tag}>{tag}</span>
                      ))}
                    </div>

                    <button className="contact-button" onClick={() => setContactItem(item)}>
                      Contact uploader
                    </button>
                  </div>
                </article>
              ))
            )}
          </div>

          {contactItem && (
            <div className="contact-panel">
              <strong>Item uploader: {contactItem.uploader_name}</strong>
              <p>Chat will be the next feature. This confirms who posted the item.</p>
              <button onClick={() => setContactItem(null)}>Close</button>
            </div>
          )}
        </section>
      )}
    </main>
  );
}

export default App;