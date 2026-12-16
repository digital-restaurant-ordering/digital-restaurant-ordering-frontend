# Digital Restaurant Ordering System
# Frontend Developer Guide

**Role:** Frontend Developer  
**Project:** Digital Restaurant Ordering System  
**Team Structure:** 3 Developers  
**Backend Developer:** Team Lead  
**Frontend Developer:** UI/UX and Frontend Implementation  
**DevOps Developer:** Infrastructure and Deployment

---

# 1. Your Role in This Project

You are responsible for developing the complete frontend of the Digital Restaurant Ordering System.

Your job is to transform the project requirements and backend API into a professional, responsive, and functional web application.

You will work closely with the Backend Developer to ensure that every frontend feature can communicate correctly with the backend.

You are responsible for:

1. Designing and implementing the user interface.
2. Developing customer-facing pages.
3. Developing the restaurant management dashboard.
4. Developing the Kitchen Display System (KDS).
5. Implementing responsive layouts.
6. Integrating Firebase Authentication.
7. Connecting frontend features to backend REST APIs.
8. Handling API responses and errors.
9. Managing frontend application state.
10. Implementing real-time updates using Socket.IO when the backend integration is ready.
11. Testing frontend functionality.
12. Fixing frontend bugs and maintaining code quality.

**Important:** You are not responsible for implementing backend business logic, database queries, or database connections.

---

# 2. Understand the System Before Coding

The Digital Restaurant Ordering System is a multi-restaurant ordering platform.

It supports multiple restaurants, with each restaurant potentially having multiple branches.

The system has three main interfaces.

## 2.1 Customer Website

Customers use this interface to:

- Register and log in.
- Discover restaurants.
- Browse restaurant branches.
- Explore food menus.
- View food details.
- Select food modifiers.
- Add items to their cart.
- Place orders.
- Choose dine-in, pickup, or delivery.
- Choose available payment methods.
- Track their orders.
- View order history.
- Manage their profiles.

Customers must register and log in before placing orders.

## 2.2 Restaurant Management Dashboard

Restaurant staff use this interface to:

- View business information.
- Manage branches.
- Manage food categories.
- Manage menu items.
- Manage food prices and availability.
- Manage modifiers.
- Manage restaurant tables.
- View and manage customer orders.
- View payment records.
- Manage inventory.
- View business reports.
- Manage restaurant staff according to their permissions.

## 2.3 Kitchen Display System (KDS)

Kitchen staff use this interface to:

- Receive incoming orders.
- View ordered food.
- View food quantities.
- View modifiers and special instructions.
- Update preparation statuses.
- Mark food as ready.
- Monitor kitchen order progress.

---

# 3. Technology Stack

Use the following technologies.

| Technology | Responsibility |
|---|---|
| HTML5 | Structure |
| CSS3 | Styling and responsive design |
| JavaScript ES Modules | Frontend application logic |
| Firebase Authentication | User authentication |
| Firebase JavaScript SDK | Frontend Firebase integration |
| Fetch API | Backend API communication |
| Socket.IO Client | Real-time communication |
| Google Material Icons | Interface icons |
| Poppins | Headings |
| Inter | Body text |

Do not introduce a frontend framework or additional major technology without discussing it with the Team Lead first.

---

# 4. Design System

The application must have a premium, modern, clean, and professional restaurant design.

The interface should feel warm, welcoming, and easy to use.

## 4.1 Brand Colors

| Color | Hex Code | Usage |
|---|---|---|
| White | #FFFFFF | Main surfaces |
| Almond White | #FFFAF3 | Background sections |
| Signal Red | #F62440 | Primary actions and highlights |
| Charcoal | #252525 | Main text |
| Warm Gray | #F1EDE7 | Secondary backgrounds |
| Muted Gray | #777777 | Secondary text |
| Border Gray | #EAE5DE | Borders |

Color ratio:

- White: 4
- Almond White: 2
- Signal Red: 1

Use Signal Red carefully. It should emphasize important actions rather than dominate the entire interface.

## 4.2 Typography

**Poppins**

Use for:
- Main headings.
- Section titles.
- Restaurant names.
- Food names.
- Dashboard headings.

**Inter**

Use for:
- Paragraphs.
- Navigation.
- Form labels.
- Buttons.
- Tables.
- Dashboard information.

## 4.3 Icons

Use Google Material Icons.

Do not use:
- Emoji.
- Stickers.
- Decorative emoji icons.

## 4.4 UI Requirements

Every page should include appropriate:

- Loading states.
- Empty states.
- Error states.
- Success feedback.
- Form validation.
- Hover states.
- Focus states.
- Disabled states.
- Responsive layouts.

Add subtle transitions and micro-interactions.

Do not sacrifice usability for animation.

---

# 5. Frontend Folder Structure

Use this structure to organize the frontend application.

```text
frontend/
│
├── index.html
│
├── public/
│   ├── images/
│   ├── logos/
│   └── favicon/
│
├── src/
│   │
│   ├── config/
│   │   ├── firebase-config.js
│   │   └── app-config.js
│   │
│   ├── services/
│   │   ├── api.service.js
│   │   ├── auth.service.js
│   │   ├── user.service.js
│   │   ├── restaurant.service.js
│   │   ├── branch.service.js
│   │   ├── category.service.js
│   │   ├── menu.service.js
│   │   ├── modifier.service.js
│   │   ├── order.service.js
│   │   ├── payment.service.js
│   │   ├── table.service.js
│   │   ├── kitchen.service.js
│   │   ├── inventory.service.js
│   │   ├── report.service.js
│   │   └── socket.service.js
│   │
│   ├── components/
│   │   ├── common/
│   │   ├── navigation/
│   │   ├── customer/
│   │   ├── admin/
│   │   └── kitchen/
│   │
│   ├── pages/
│   │   ├── customer/
│   │   ├── auth/
│   │   ├── admin/
│   │   └── kitchen/
│   │
│   ├── state/
│   │   ├── auth.state.js
│   │   ├── cart.state.js
│   │   └── app.state.js
│   │
│   ├── utils/
│   │   ├── format-currency.js
│   │   ├── format-date.js
│   │   ├── validators.js
│   │   └── storage.js
│   │
│   ├── styles/
│   │   ├── variables.css
│   │   ├── reset.css
│   │   ├── typography.css
│   │   ├── global.css
│   │   ├── components.css
│   │   ├── customer.css
│   │   ├── admin.css
│   │   └── kitchen.css
│   │
│   └── main.js
│
├── .env.example
├── .gitignore
└── README.md
```

You may create additional files when necessary, but maintain clear separation between pages, reusable components, services, and styles.

---

# 6. Page Development Requirements

Develop each page according to its own responsibility.

Do not mix unrelated page content.

## Phase 1: Authentication

Pages:

| Page | Route |
|---|---|
| Login | `/login` |
| Register | `/register` |
| Forgot Password | `/forgot-password` |

Requirements:

- Customer registration.
- User login.
- Password validation.
- Password confirmation.
- Firebase authentication.
- Logout.
- Authentication state handling.
- Error and success messages.

The frontend must use Firebase Authentication rather than implementing its own password authentication.

## Phase 2: Customer Website

| Page | Route |
|---|---|
| Home | `/` |
| Restaurants | `/restaurants` |
| Restaurant Menu | `/restaurants/:restaurantId/branches/:branchId` |
| Food Details | `/food/:itemId` |
| Cart | `/cart` |
| Checkout | `/checkout` |
| Order Tracking | `/orders/:orderId` |
| My Orders | `/account/orders` |
| Favorites | `/account/favorites` |
| Profile | `/account/profile` |

### Home Page

Include:
- Hero section.
- Featured restaurants.
- Popular food.
- How it works.
- Promotional section.
- Footer.

### Restaurants Page

Include:
- Restaurant listing.
- Restaurant search.
- Restaurant information.
- Available branches.
- Restaurant status.

### Restaurant Menu Page

Include:
- Restaurant information.
- Branch information.
- Food categories.
- Menu item cards.
- Food prices.
- Availability indicators.
- Menu search.

### Food Details Page

Include:
- Food image.
- Food name.
- Description.
- Price.
- Modifiers.
- Quantity selector.
- Special instructions.
- Add to cart button.

### Cart Page

Include:
- Selected food.
- Selected modifiers.
- Quantity controls.
- Item totals.
- Remove item.
- Subtotal.

For the MVP, one cart/order must belong to one restaurant branch.

### Checkout Page

Include:
- Customer information.
- Selected branch.
- Order type.
- Table selection for dine-in.
- Delivery address for delivery.
- Customer note.
- Payment method.
- Order summary.
- Place order button.

Supported order types:
- Dine-in.
- Pickup.
- Delivery.

Supported payment methods:
- Cash.
- Digital payment methods supported by the backend.

### Order Tracking Page

Include:
- Order number.
- Order information.
- Food details.
- Order status.
- Payment status.
- Order history.
- Real-time status updates when available.

### Profile Page

Include:
- Full name.
- Email.
- Phone number.
- Edit profile.
- Logout.

Favorites must only be implemented when an approved backend API and data model are available.

## Phase 3: Restaurant Management Dashboard

Pages:

| Page | Route |
|---|---|
| Dashboard | `/admin/dashboard` |
| Orders | `/admin/orders` |
| Restaurants | `/admin/restaurants` |
| Branches | `/admin/branches` |
| Menu | `/admin/menu` |
| Categories | `/admin/categories` |
| Modifiers | `/admin/modifiers` |
| Tables | `/admin/tables` |
| Staff | `/admin/staff` |
| Payments | `/admin/payments` |
| Inventory | `/admin/inventory` |
| Reports | `/admin/reports` |
| Settings | `/admin/settings` |

Each page must have:

- Page title.
- Clear content hierarchy.
- Appropriate actions.
- Search and filters when relevant.
- Loading and empty states.
- Error handling.
- Responsive design.

Do not display management controls to users who lack the required permissions.

## Phase 4: Kitchen Display System

Pages:

| Page | Route |
|---|---|
| Incoming Orders | `/kitchen/orders` |
| Preparing | `/kitchen/preparing` |
| Ready | `/kitchen/ready` |
| Settings | `/kitchen/settings` |

The KDS should prioritize readability and operational speed.

Display:
- Order number.
- Order type.
- Time received.
- Food name.
- Quantity.
- Modifiers.
- Special instructions.
- Preparation status.

Implement status actions only when the corresponding backend endpoints are available.

---

# 7. Firebase Authentication Integration

Firebase Authentication is used for customer and staff authentication.

The frontend developer is responsible for integrating the Firebase JavaScript SDK.

## 7.1 Registration Workflow

```text
Registration Form
       |
       v
Firebase Authentication
       |
       v
Firebase Account Created
       |
       v
Get Firebase ID Token
       |
       v
POST /api/v1/users/sync
       |
       v
Backend Synchronizes User
       |
       v
GET /api/v1/users/me
       |
       v
Open Customer Interface
```

## 7.2 Login Workflow

```text
Login Form
    |
    v
Firebase Authentication
    |
    v
Login Successful
    |
    v
Get Firebase ID Token
    |
    v
POST /api/v1/users/sync
    |
    v
GET /api/v1/users/me
    |
    v
Load User Profile and Permissions
    |
    v
Navigate to Authorized Page
```

## 7.3 Firebase ID Token

The backend uses Firebase Admin SDK to verify the Firebase ID token.

Every protected API request must include:

```http
Authorization: Bearer FIREBASE_ID_TOKEN
```

Use:

```js
const token = await auth.currentUser.getIdToken();
```

Important differences:

| Value | Purpose |
|---|---|
| Firebase UID | Identifies the Firebase account |
| Firebase ID Token | Authenticates API requests |
| PostgreSQL User ID | Identifies the user record in the database |

Never use Firebase UID or PostgreSQL User ID as the bearer token.

Never expose Firebase Admin service-account credentials in frontend code.

## 7.4 Current User API

The backend currently provides:

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/v1/users/sync` | Synchronize Firebase user with PostgreSQL |
| GET | `/api/v1/users/me` | Retrieve current user profile |
| PATCH | `/api/v1/users/me` | Update current user profile |

These endpoints are already part of the backend implementation.

---

# 8. Backend API Integration

The frontend must communicate with the backend through a centralized API service.

Development base URL:

```text
http://localhost:5000/api/v1
```

Production base URL must be supplied by the DevOps Developer.

## 8.1 API Service

Create:

`src/services/api.service.js`

Responsibilities:

- Set the backend base URL.
- Attach Firebase ID tokens.
- Send HTTP requests.
- Parse API responses.
- Handle HTTP errors.
- Return consistent results.

Example:

```js
export async function apiRequest(endpoint, options = {}) {
    const user = auth.currentUser;

    const token = user
        ? await user.getIdToken()
        : null;

    const headers = {
        ...options.headers
    };

    if (options.body !== undefined) {
        headers["Content-Type"] = "application/json";
    }

    if (token) {
        headers.Authorization = `Bearer ${token}`;
    }

    const response = await fetch(
        `${API_BASE_URL}${endpoint}`,
        {
            ...options,
            headers
        }
    );

    const data = response.status === 204
        ? null
        : await response.json();

    if (!response.ok) {
        throw new Error(
            data?.message || "Request failed."
        );
    }

    return data;
}
```

This example assumes `auth` and `API_BASE_URL` are imported from the appropriate configuration files.

## 8.2 Feature Services

Do not write fetch requests repeatedly inside page components.

Create feature-specific service files.

Example:

`src/services/user.service.js`

```js
import { apiRequest } from "./api.service.js";

export function syncUser() {
    return apiRequest("/users/sync", {
        method: "POST"
    });
}

export function getMyProfile() {
    return apiRequest("/users/me");
}

export function updateMyProfile(profile) {
    return apiRequest("/users/me", {
        method: "PATCH",
        body: JSON.stringify(profile)
    });
}
```

Pages should call feature services instead of directly communicating with backend endpoints.

## 8.3 API Integration Rules

1. Never connect directly to PostgreSQL.
2. Never write SQL in frontend code.
3. Never hardcode Firebase ID tokens.
4. Never assume an endpoint exists without confirmation.
5. Never calculate final order totals as the source of truth.
6. Always handle API errors.
7. Always show loading states during asynchronous requests.
8. Use the backend's actual response structure.
9. Confirm API contracts with the Backend Developer.

---

# 9. Important Business Rules

The frontend must respect the backend's business rules.

## 9.1 Customer Ordering

- Customers must authenticate before ordering.
- Customers must select a restaurant branch.
- An order belongs to one branch.
- Customers can choose dine-in, pickup, or delivery.
- Dine-in requires a table.
- Delivery requires a delivery address.
- The backend validates the selected menu items.
- The backend calculates the final order total.

## 9.2 Menu and Pricing

- Menu items belong to categories.
- Branches determine their own menu prices and availability.
- Modifiers can add additional prices.
- Unavailable food must not be orderable.
- The frontend must display prices using the correct currency.

## 9.3 Order Statuses

Use the backend's exact status values:

| Backend Value | Frontend Label |
|---|---|
| `placed` | Order Placed |
| `accepted` | Accepted |
| `preparing` | Preparing |
| `ready` | Ready |
| `completed` | Completed |
| `canceled` | Canceled |
| `refunded` | Refunded |

Payment status is separate from order status.

## 9.4 Currency

Supported currencies:

- USD
- KHR

Never combine different currencies in the same calculation.

## 9.5 User Roles

The project defines:

- Customer
- Admin
- Manager
- Cashier
- Server
- Cook
- Driver

The backend is responsible for verifying permissions.

The frontend should display the appropriate interface according to trusted user and membership information returned by the backend.

Never allow users to assign themselves staff roles.

---

# 10. Real-Time Communication

The project uses Socket.IO for real-time functionality.

The frontend will use Socket.IO Client when the backend real-time events are ready.

Potential use cases:

- New orders appearing in the kitchen.
- Kitchen preparation updates.
- Order status updates.
- Management dashboard order notifications.

The exact event names, payloads, and room authorization rules must be agreed upon with the Backend Developer.

Do not invent production event names.

The frontend must:

- Connect after the required authentication is available.
- Handle connection failures.
- Reconnect when appropriate.
- Remove event listeners when components are destroyed.
- Avoid duplicate event subscriptions.
- Update the interface without refreshing the entire page.

---

# 11. Git Branch and Team Workflow

The team uses GitHub for collaboration.

The Frontend Developer must work on the frontend branch.

Recommended branch:

```text
feature/frontend
```

Create smaller branches for individual tasks when needed:

```text
feature/frontend-auth
feature/frontend-customer
feature/frontend-dashboard
feature/frontend-kds
```

## 11.1 Development Workflow

```text
main
 |
 +---- develop
         |
         +---- feature/frontend
                   |
                   +---- feature/frontend-auth
                   +---- feature/frontend-customer
                   +---- feature/frontend-dashboard
                   +---- feature/frontend-kds
```

Follow the team's actual Git branch policy if the Team Lead establishes a different structure.

## 11.2 Commit Convention

Use clear commit messages.

Examples:

```text
feat: create customer homepage
feat: implement Firebase login
feat: integrate user profile API
feat: implement restaurant listing
feat: create restaurant dashboard
fix: resolve cart quantity issue
fix: handle expired authentication token
style: improve responsive navbar
refactor: centralize API service
```

## 11.3 Before Creating a Pull Request

- Test the feature.
- Check responsive layouts.
- Remove unnecessary console logs.
- Confirm there are no exposed secrets.
- Check that existing features still work.
- Ensure the code follows the agreed folder structure.

---

# 12. Communication With Backend Developer

The Frontend Developer and Backend Developer must agree on API contracts before integrating features.

For every API, confirm:

1. Endpoint URL.
2. HTTP method.
3. Authentication requirement.
4. Required headers.
5. Request body.
6. Query parameters.
7. Response structure.
8. Error responses.
9. Required user permissions.

## Example API Agreement

**Feature:** Retrieve current user profile.

| Property | Value |
|---|---|
| Method | GET |
| Endpoint | `/api/v1/users/me` |
| Authentication | Firebase ID Token |
| Request Body | None |
| Response | User profile |

When an endpoint is not ready, the frontend developer may use temporary mock data for layout development.

However, mock data must be clearly separated from real API services and removed or replaced before integration is considered complete.

Do not create fake API success responses and treat them as production functionality.

---

# 13. Development Phases and Task Assignment

Follow this development sequence.

## Phase 1 — Frontend Foundation

Tasks:

- [ ] Initialize frontend project.
- [ ] Create folder structure.
- [ ] Set up HTML entry point.
- [ ] Create global CSS variables.
- [ ] Set up Poppins and Inter fonts.
- [ ] Integrate Material Icons.
- [ ] Create reusable buttons and inputs.
- [ ] Create navigation components.
- [ ] Configure Firebase.
- [ ] Configure backend base URL.
- [ ] Create centralized API service.

**Deliverable:** Working frontend foundation.

## Phase 2 — Authentication

Tasks:

- [ ] Create registration page.
- [ ] Create login page.
- [ ] Create forgot-password page.
- [ ] Integrate Firebase Authentication.
- [ ] Implement logout.
- [ ] Implement Firebase ID token handling.
- [ ] Integrate user synchronization API.
- [ ] Integrate current user profile API.
- [ ] Implement protected pages.
- [ ] Test authentication errors.

**Deliverable:** Working authentication connected to the backend.

## Phase 3 — Customer Website

Tasks:

- [ ] Create homepage.
- [ ] Create restaurant listing.
- [ ] Create restaurant details and branch selection.
- [ ] Create menu page.
- [ ] Create food details.
- [ ] Implement modifiers selection.
- [ ] Implement cart.
- [ ] Create checkout.
- [ ] Create order tracking.
- [ ] Create order history.
- [ ] Create customer profile.
- [ ] Integrate available backend APIs.

**Deliverable:** Functional customer ordering interface.

## Phase 4 — Restaurant Management Dashboard

Tasks:

- [ ] Create dashboard layout.
- [ ] Create sidebar navigation.
- [ ] Create dashboard overview.
- [ ] Create order management.
- [ ] Create restaurant and branch management.
- [ ] Create menu management.
- [ ] Create category management.
- [ ] Create modifier management.
- [ ] Create table management.
- [ ] Create staff management.
- [ ] Create payment management.
- [ ] Create inventory management.
- [ ] Create reports.

**Deliverable:** Functional restaurant management interface.

## Phase 5 — Kitchen Display System

Tasks:

- [ ] Create KDS layout.
- [ ] Create incoming orders view.
- [ ] Create preparing orders view.
- [ ] Create ready orders view.
- [ ] Display modifiers and special instructions.
- [ ] Implement authorized status actions.
- [ ] Integrate Socket.IO when backend events are ready.

**Deliverable:** Functional kitchen interface.

## Phase 6 — Testing and Integration

Tasks:

- [ ] Test all navigation.
- [ ] Test Firebase authentication.
- [ ] Test protected pages.
- [ ] Test API integrations.
- [ ] Test customer ordering workflow.
- [ ] Test management workflows.
- [ ] Test kitchen workflows.
- [ ] Test error handling.
- [ ] Test responsive design.
- [ ] Fix UI and integration bugs.

**Deliverable:** Frontend ready for deployment.

---

# 14. Coding Standards

Follow these rules:

### HTML

- Use semantic HTML.
- Keep markup readable.
- Use accessible form labels.
- Use meaningful button text.

### CSS

- Use reusable classes.
- Avoid unnecessary duplicated styles.
- Use CSS variables.
- Keep responsive styles organized.
- Avoid inline styles unless necessary.

### JavaScript

- Use ES Modules.
- Use `const` by default.
- Use `let` when reassignment is required.
- Use async/await for asynchronous operations.
- Separate API logic from UI logic.
- Use descriptive function and variable names.
- Handle errors with try/catch.
- Avoid unnecessary global variables.

### Security

- Never expose Firebase Admin credentials.
- Never store passwords manually.
- Never trust frontend role checks as authorization.
- Never store or hardcode Firebase ID tokens.
- Never put secrets in public frontend environment variables.
- Never connect directly to the production database.

---

# 15. Definition of Done

A feature is considered complete only when:

- [ ] The UI is implemented.
- [ ] The page is responsive.
- [ ] Navigation works.
- [ ] Forms are validated.
- [ ] Loading states are implemented.
- [ ] Error states are implemented.
- [ ] Backend API integration works where an API exists.
- [ ] Authentication requirements are respected.
- [ ] Permission requirements are respected.
- [ ] No major console errors remain.
- [ ] The feature has been tested.
- [ ] The code has been committed and reviewed.

A beautiful UI with nonfunctional buttons is not a completed feature.

A page using mock data is not considered backend-integrated.

---

# 16. Final Responsibilities

The Frontend Developer owns:

- Customer interface.
- Restaurant management interface.
- Kitchen interface.
- Responsive design.
- Firebase frontend integration.
- Backend API integration.
- Frontend state management.
- Frontend testing.

The Backend Developer owns:

- Express application.
- REST APIs.
- Firebase Admin verification.
- Authorization.
- Business logic.
- PostgreSQL.
- Order processing.
- Payment records.
- Inventory logic.
- Socket.IO server and event contracts.

The DevOps Developer owns:

- Deployment infrastructure.
- Environment configuration.
- Hosting.
- Domain and HTTPS.
- CI/CD.
- Production deployment.
- Infrastructure monitoring.

All three developers must coordinate before changing shared API contracts, authentication behavior, or deployment configuration.

**Final Rule:** Build the frontend based on the actual README, backend API documentation, and agreed business requirements. Do not independently invent backend functionality or change the system architecture.
