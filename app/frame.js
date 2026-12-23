// Meta CSP can't set frame-ancestors, so refuse to run inside someone else's frame.
if (window.top !== window.self) window.top.location = window.location;
