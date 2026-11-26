export const dashboardNavigation = [
  { label: "Dashboard", href: "/dashboard", icon: "dashboard", ready: true },
  { label: "Products", href: "/dashboard/products", icon: "products", ready: true },
  { label: "Inventory", href: "/dashboard/inventory", icon: "inventory", ready: true },
  { label: "Categories", href: "/dashboard/products?view=categories", icon: "categories", ready: true },
  { label: "Purchases", href: "/dashboard/purchases", icon: "purchases", ready: true },
  { label: "Suppliers", href: "/dashboard/suppliers", icon: "suppliers", ready: true },
  { label: "Customers", href: "/dashboard/customers", icon: "customers", ready: true },
  { label: "POS / Sales", href: "/dashboard/pos", icon: "sales", ready: true },
  { label: "Credit Ledger", href: "/dashboard/credit-ledger", icon: "credit", ready: true },
  { label: "Payments", href: "/dashboard/payments", icon: "payments", ready: true },
  { label: "Returns", href: "/dashboard/returns", icon: "returns", ready: true },
  { label: "Orders", href: "/dashboard/orders", icon: "orders", ready: true },
  { label: "Expenses", href: "/dashboard/expenses", icon: "expenses", ready: true },
  { label: "Reports", href: "/dashboard/reports", icon: "reports", ready: true },
  { label: "Users", href: "/dashboard/users", icon: "users", ready: true },
  { label: "Audit Log", href: "/dashboard/audit-logs", icon: "audit", ready: true },
  { label: "Notifications", href: "/dashboard/notifications", icon: "notifications", ready: true },
  { label: "Settings", href: "/dashboard/settings", icon: "settings", ready: true },
] as const;

export const quickActions = [
  { title: "New Sale", description: "Open POS and bill a customer.", href: "/dashboard/pos", icon: "sales" },
  { title: "Receive Stock", description: "Record a supplier purchase.", href: "/dashboard/purchases?view=new", icon: "purchases" },
  { title: "Add Product", description: "Add a product to the catalog.", href: "/dashboard/products?view=new", icon: "products" },
  { title: "Customer Credit", description: "Review udhaar balances.", href: "/dashboard/credit-ledger", icon: "credit" },
] as const;