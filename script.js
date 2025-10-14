//
// --- Campus FoodShare Hub: Main Application Script ---
//

// --- MODULE 1: APPLICATION STATE & MOCK DATA ---
// Manages the "single source of truth" for the application's data.
const AppState = {
    currentUser: {
        name: "Alex",
        shares: 5,
        claims: 8
    },
    foodListings: [
        { id: 1, name: "3 Pizza Slices", location: "Library Cafe", sharedBy: "Sarah P.", tags: ['vegetarian'], expiryTime: 60, postTime: Date.now() - 3.6e6 }, // 1 hr ago
        { id: 2, name: "Vegan Burrito Bowl", location: "Student Union", sharedBy: "Mike T.", tags: ['vegan'], expiryTime: 45, postTime: Date.now() - 1.8e6 }, // 30 mins ago
        { id: 3, name: "Dozen Donuts", location: "Admin Building", sharedBy: "Jenny L.", tags: [], expiryTime: 120, postTime: Date.now() }
    ],
    leaderboard: [
        { name: 'Sarah P.', shares: 8 },
        { name: 'Mike T.', shares: 6 },
        { name: 'You (Alex)', shares: 5 },
        { name: 'Jenny L.', shares: 3 },
    ],
    alertKeywords: new Set(['vegan']),
    activeTimers: {},
    ui: {
        theme: 'light',
        currentSort: 'newest',
        searchQuery: ''
    }
};

// --- MODULE 2: UI COMPONENT FACTORY ---
// Responsible for creating dynamic HTML elements (components).
const UIComponents = {
    createFoodCard(item) {
        const card = document.createElement('div');
        card.className = 'food-card neumorphic-outset';
        card.id = `food-${item.id}`;
        card.innerHTML = `
            <h4>${item.name}</h4>
            <p><i class="fas fa-map-marker-alt"></i> <strong>Location:</strong> ${item.location}</p>
            <p><i class="fas fa-user"></i> <strong>Shared by:</strong> ${item.sharedBy}</p>
            <div class="timer" id="timer-${item.id}"></div>
            <button class="claim-btn neumorphic-outset neumorphic-button">Claim Item</button>
        `;
        card.querySelector('.claim-btn').addEventListener('click', () => App.handleClaimItem(item));
        return card;
    },

    createModal(title, contentHTML, modalClass = '') {
        const modalOverlay = document.createElement('div');
        modalOverlay.className = 'modal-overlay';
        modalOverlay.innerHTML = `
            <div class="modal-content neumorphic-outset ${modalClass}">
                <button class="close-btn" aria-label="Close modal">&times;</button>
                <h2>${title}</h2>
                ${contentHTML}
            </div>
        `;
        modalOverlay.querySelector('.close-btn').addEventListener('click', App.closeModal);
        modalOverlay.addEventListener('click', (e) => { if (e.target === modalOverlay) App.closeModal(); });
        return modalOverlay;
    },

    createToast(message, type = 'info') {
        const toast = document.createElement('div');
        toast.className = `toast neumorphic-outset ${type}`;
        toast.textContent = message;
        return toast;
    }
};

// --- MODULE 3: MAIN APPLICATION LOGIC (App) ---
// Orchestrates the entire application flow.
const App = {
    // Initialization
    init() {
        this.cacheDOMElements();
        this.registerEventListeners();
        this.renderAll();
        this.loadTheme();
    },

    cacheDOMElements() {
        this.DOMElements = {
            html: document.documentElement,
            header: document.querySelector('.site-header'),
            dashboardBtn: document.getElementById('dashboard-btn'),
            themeToggleBtn: document.getElementById('theme-toggle-btn'),
            shareFoodBtn: document.getElementById('share-food-btn'),
            leaderboardList: document.getElementById('leaderboard-list'),
            addAlertBtn: document.getElementById('add-alert-btn'),
            alertKeywordInput: document.getElementById('alert-keyword-input'),
            alertList: document.getElementById('alert-list'),
            searchInput: document.getElementById('search-input'),
            sortSelect: document.getElementById('sort-select'),
            listingsGrid: document.getElementById('food-listings-grid'),
            modalContainer: document.getElementById('modal-container'),
            toastContainer: document.getElementById('toast-container'),
        };
    },

    registerEventListeners() {
        this.DOMElements.themeToggleBtn.addEventListener('click', () => this.toggleTheme());
        this.DOMElements.shareFoodBtn.addEventListener('click', () => this.handleShareFood());
        this.DOMElements.dashboardBtn.addEventListener('click', () => this.handleDashboard());
        this.DOMElements.addAlertBtn.addEventListener('click', () => this.handleAddAlert());
        this.DOMElements.searchInput.addEventListener('input', (e) => this.handleFilterChange('searchQuery', e.target.value));
        this.DOMElements.sortSelect.addEventListener('change', (e) => this.handleFilterChange('currentSort', e.target.value));
    },

    // Render Functions: Update the UI based on AppState
    renderAll() {
        this.renderFoodListings();
        this.renderLeaderboard();
        this.renderAlerts();
    },

    renderFoodListings() {
        const grid = this.DOMElements.listingsGrid;
        // Clear previous timers
        Object.values(AppState.activeTimers).forEach(clearInterval);
        AppState.activeTimers = {};
        grid.innerHTML = '';

        const filteredListings = AppState.foodListings
            .filter(item => item.name.toLowerCase().includes(AppState.ui.searchQuery.toLowerCase()))
            .sort((a, b) => {
                if (AppState.ui.currentSort === 'expiring') {
                    const aRemaining = (a.postTime + a.expiryTime * 60000) - Date.now();
                    const bRemaining = (b.postTime + b.expiryTime * 60000) - Date.now();
                    return aRemaining - bRemaining;
                }
                return b.postTime - a.postTime; // newest first
            });

        if (filteredListings.length === 0) {
            grid.innerHTML = `<p>No listings found. Why not share something?</p>`;
            return;
        }

        filteredListings.forEach(item => {
            const card = UIComponents.createFoodCard(item);
            grid.appendChild(card);
            this.startTimer(item);
        });
    },

    renderLeaderboard() {
        const list = this.DOMElements.leaderboardList;
        list.innerHTML = '';
        AppState.leaderboard.forEach(user => {
            const li = document.createElement('li');
            li.textContent = `${user.name} - ${user.shares} shares`;
            list.appendChild(li);
        });
    },

    renderAlerts() {
        const list = this.DOMElements.alertList;
        list.innerHTML = '';
        AppState.alertKeywords.forEach(keyword => {
            const li = document.createElement('li');
            li.textContent = keyword;
            list.appendChild(li);
        });
    },

    // Handlers for User Interactions
    handleShareFood() {
        const content = `
            <form id="share-food-form">
                <input name="name" type="text" placeholder="Food item name" class="neumorphic-inset" required>
                <input name="location" type="text" placeholder="Pickup location" class="neumorphic-inset" required>
                <input name="tags" type="text" placeholder="Tags (e.g., vegan)" class="neumorphic-inset">
                <button type="submit" class="action-btn neumorphic-outset neumorphic-button">Share Now</button>
            </form>
        `;
        const modal = UIComponents.createModal('Share Your Surplus Food', content);
        this.DOMElements.modalContainer.appendChild(modal);

        modal.querySelector('form').addEventListener('submit', (e) => {
            e.preventDefault();
            const formData = new FormData(e.target);
            const newItem = {
                id: Date.now(),
                name: formData.get('name'),
                location: formData.get('location'),
                sharedBy: AppState.currentUser.name,
                tags: formData.get('tags').split(',').map(t => t.trim()),
                expiryTime: 60, // default
                postTime: Date.now()
            };
            AppState.foodListings.unshift(newItem);
            this.showToast(`${newItem.name} has been shared!`);
            this.closeModal();
            this.renderFoodListings();
        });
    },
    
    handleDashboard() {
        const content = `<p>Coming soon! Here you will see your stats and badges.</p>`;
        const modal = UIComponents.createModal(`${AppState.currentUser.name}'s Dashboard`, content);
        this.DOMElements.modalContainer.appendChild(modal);
    },

    handleAddAlert() {
        const keyword = this.DOMElements.alertKeywordInput.value.trim().toLowerCase();
        if(keyword) {
            AppState.alertKeywords.add(keyword);
            this.DOMElements.alertKeywordInput.value = '';
            this.renderAlerts();
            this.showToast(`Alert for "${keyword}" added.`);
        }
    },
    
    handleFilterChange(key, value) {
        AppState.ui[key] = value;
        this.renderFoodListings();
    },
    
    handleClaimItem(item) {
        this.showToast(`You have claimed "${item.name}"! Please proceed to the location.`);
    },
    
    closeModal() {
        this.DOMElements.modalContainer.innerHTML = '';
    },
    
    startTimer(item) {
        const timerEl = document.getElementById(`timer-${item.id}`);
        const update = () => {
            const remainingSeconds = ((item.postTime + item.expiryTime * 60000) - Date.now()) / 1000;
            if (remainingSeconds <= 0) {
                timerEl.textContent = 'Expired';
                clearInterval(AppState.activeTimers[item.id]);
            } else {
                const minutes = Math.floor(remainingSeconds / 60);
                const seconds = Math.floor(remainingSeconds % 60);
                timerEl.textContent = `Expires in: ${minutes}m ${seconds.toString().padStart(2, '0')}s`;
            }
        };
        update();
        AppState.activeTimers[item.id] = setInterval(update, 1000);
    },
    
    showToast(message) {
        const toast = UIComponents.createToast(message);
        this.DOMElements.toastContainer.appendChild(toast);
        setTimeout(() => toast.classList.add('show'), 100); // Trigger animation
        setTimeout(() => {
            toast.classList.remove('show');
            setTimeout(() => toast.remove(), 500); // Remove after animation
        }, 3000);
    },

    // Theme Management
    toggleTheme() {
        AppState.ui.theme = AppState.ui.theme === 'light' ? 'dark' : 'light';
        this.DOMElements.html.className = `${AppState.ui.theme}-mode`;
        this.DOMElements.themeToggleBtn.innerHTML = AppState.ui.theme === 'light' ? '<i class="fas fa-moon"></i>' : '<i class="fas fa-sun"></i>';
        localStorage.setItem('theme', AppState.ui.theme);
    },
    loadTheme() {
        const savedTheme = localStorage.getItem('theme') || 'light';
        AppState.ui.theme = savedTheme;
        if(savedTheme === 'dark') { this.toggleTheme(); } // Toggle if needed
    }
};

// --- KICKSTART THE APPLICATION ---
App.init();