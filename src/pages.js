document.addEventListener("DOMContentLoaded", () => {
  // Contact Form Handler
  const contactForm = document.getElementById("contactForm");
  const contactStatus = document.getElementById("contactStatus");

  if (contactForm && contactStatus) {
    contactForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const name = document.getElementById("cName").value.trim();
      contactStatus.textContent = `Thank you, ${name}. Your message has been received and we will respond within 24 hours.`;
      contactForm.reset();
    });
  }

  // Partner Form Handler
  const partnerForm = document.getElementById("partnerForm");
  const partnerStatus = document.getElementById("partnerStatus");

  if (partnerForm && partnerStatus) {
    partnerForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const company = document.getElementById("pCompany").value.trim();
      partnerStatus.textContent = `Application submitted for ${company}. Our partnerships team will get in touch shortly.`;
      partnerForm.reset();
    });
  }
});