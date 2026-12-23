import { useState, useEffect, useCallback } from "react";

import {
  LayoutDashboard,
  FileText,
  Layers,
  ShieldCheck,
  Settings,
  LogOut,
  Search,
  Bell,
  Plus,
  MapPin,
  Clock,
  AlertTriangle,
  CheckCircle,
  Hourglass,
  X,
  Menu,
  ChevronDown,
  Building2,
  Users,
  Filter,
  MoreHorizontal,
  LockKeyhole,
  User,
} from "lucide-react";

import "./App.css";

const API_BASE = "http://127.0.0.1:5000/api";

const departments = [
  "Municipal Corporation",
  "Water Supply",
  "Roads & Buildings",
  "Electricity",
  "Police",
  "Sanitation",
];

const departmentCategories = {
  "Municipal Corporation": [
    "Municipal Services",
    "Public Facilities",
    "Other",
  ],
  "Water Supply": [
    "Water Supply",
    "Pipeline Leakage",
    "Water Quality",
    "Other",
  ],
  "Roads & Buildings": [
    "Roads",
    "Bridges",
    "Buildings",
    "Other",
  ],
  Electricity: [
    "Electricity",
    "Street Lights",
    "Power Supply",
    "Other",
  ],
  Police: [
    "Public Safety",
    "Traffic",
    "Law and Order",
    "Other",
  ],
  Sanitation: [
    "Sanitation",
    "Drainage",
    "Garbage Collection",
    "Other",
  ],
};

const priorityOrder = {
  Critical: 1,
  High: 2,
  Medium: 3,
  Low: 4,
};

const navigation = [
  { name: "Overview", icon: LayoutDashboard },
  { name: "All Complaints", icon: FileText },
  { name: "Incident Clusters", icon: Layers },
  { name: "Priority Management", icon: AlertTriangle },
  { name: "Resolution Tracking", icon: ShieldCheck },
];

function emptyForm(department = "") {
  return {
    description: "",
    location: "",
    date: "",
    time: "",
    category: departmentCategories[department]?.[0] || "",
    severity: "Medium",
  };
}

function isHighPriority(complaint) {
  return (
    complaint.severity === "High" ||
    complaint.severity === "Critical"
  );
}

function matchesSearch(item, search) {
  const query = search.trim().toLowerCase();

  if (!query) return true;

  return [
    item.id,
    item.incident_id,
    item.description,
    item.representative_description,
    item.category,
    item.location,
  ].some((value) =>
    String(value ?? "").toLowerCase().includes(query)
  );
}

async function readApiResponse(response) {
  const result = await response.json();

  if (!response.ok || !result.success) {
    throw new Error(result.message || "The backend request failed.");
  }

  return result;
}

function App() {
  // =====================================================
  // LOGIN STATES
  // =====================================================

  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [selectedDepartment, setSelectedDepartment] = useState("");
  const [employeeId, setEmployeeId] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");

  // =====================================================
  // BACKEND DATA
  // =====================================================

  const [complaints, setComplaints] = useState([]);
  const [incidents, setIncidents] = useState([]);
  const [backendConnected, setBackendConnected] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  // =====================================================
  // DASHBOARD STATES
  // =====================================================

  const [activePage, setActivePage] = useState("Overview");
  const [activeFilter, setActiveFilter] = useState("All");
  const [searchTerm, setSearchTerm] = useState("");
  const [filterStatus, setFilterStatus] = useState("All");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [formData, setFormData] = useState(emptyForm());

  // =====================================================
  // LOAD DEPARTMENT DATA FROM FLASK
  // =====================================================

  const fetchDepartmentData = useCallback(async (signal) => {
    if (!selectedDepartment) return false;

    setIsLoading(true);
    setErrorMessage("");

    try {
      const department = encodeURIComponent(selectedDepartment);

      const [complaintResponse, incidentResponse] = await Promise.all([
        fetch(`${API_BASE}/complaints?department=${department}`, {
          signal,
        }),

        fetch(`${API_BASE}/incidents?department=${department}`, {
          signal,
        }),
      ]);

      const [complaintData, incidentData] = await Promise.all([
        readApiResponse(complaintResponse),
        readApiResponse(incidentResponse),
      ]);

      if (
        !Array.isArray(complaintData.complaints) ||
        !Array.isArray(incidentData.incidents)
      ) {
        throw new Error("The backend returned an unexpected response.");
      }

      if (signal?.aborted) return false;

      setComplaints(complaintData.complaints);
      setIncidents(incidentData.incidents);

      setBackendConnected(true);

      return true;

    } catch (error) {

      if (error.name === "AbortError" || signal?.aborted) {
        return false;
      }

      console.error("Department data error:", error);

      setBackendConnected(false);
      setComplaints([]);
      setIncidents([]);

      setErrorMessage(
        "Could not load department data. Make sure Flask is running on port 5000, then retry."
      );

      return false;

    } finally {

      if (!signal?.aborted) {
        setIsLoading(false);
      }

    }
  }, [selectedDepartment]);

  useEffect(() => {

    if (!isLoggedIn || !selectedDepartment) return;

    const controller = new AbortController();

    fetchDepartmentData(controller.signal);

    return () => controller.abort();

  }, [isLoggedIn, selectedDepartment, fetchDepartmentData]);

  // =====================================================
  // LOGIN AND LOGOUT
  // =====================================================

  function handleLogin(e) {

    e.preventDefault();

    if (!selectedDepartment || !employeeId.trim() || !password.trim()) {

      setLoginError("Please fill in all the login details.");

      return;
    }

    // Demo login only.

    setLoginError("");
    setMessage("");
    setErrorMessage("");

    setComplaints([]);
    setIncidents([]);

    setBackendConnected(false);

    setActivePage("Overview");
    setActiveFilter("All");

    setSearchTerm("");
    setFilterStatus("All");

    setFormData(emptyForm(selectedDepartment));

    setIsLoggedIn(true);
  }

  function handleLogout() {

    setIsLoggedIn(false);

    setSelectedDepartment("");
    setEmployeeId("");
    setPassword("");

    setLoginError("");

    setComplaints([]);
    setIncidents([]);

    setBackendConnected(false);
    setIsLoading(false);

    setActivePage("Overview");
    setActiveFilter("All");

    setShowForm(false);
    setSidebarOpen(false);

    setSearchTerm("");
    setFilterStatus("All");

    setMessage("");
    setErrorMessage("");

    setFormData(emptyForm());
  }

  // =====================================================
  // DEPARTMENT DATA
  // =====================================================

  const departmentComplaints = complaints.filter(
    (item) => item.department === selectedDepartment
  );

  const departmentIncidents = incidents.filter(
    (item) => item.department === selectedDepartment
  );

  // Map complaint IDs to their records.

  const complaintById = new Map(
    departmentComplaints.map((item) => [
      String(item.id),
      item,
    ])
  );

  // =====================================================
  // GET HIGHEST SEVERITY OF AN INCIDENT
  // =====================================================

  function getIncidentSeverity(incident) {

    const linkedComplaints = (incident.complaint_ids || [])
      .map((id) => complaintById.get(String(id)))
      .filter(Boolean);

    const severities = linkedComplaints
      .map((item) => item.severity)
      .sort(
        (a, b) =>
          (priorityOrder[a] || 5) -
          (priorityOrder[b] || 5)
      );

    return severities[0] || "—";
  }

  // =====================================================
  // DASHBOARD STATISTICS
  // =====================================================

  const totalComplaints = departmentComplaints.length;

  const uniqueIncidents = departmentIncidents.length;

  // IMPORTANT:
  // Count unique incidents instead of original complaints.

  const highPriority = departmentIncidents.filter((incident) => {

    const severity = getIncidentSeverity(incident);

    return severity === "High" || severity === "Critical";

  }).length;

  const pending = departmentComplaints.filter(
    (item) => item.status === "Pending"
  ).length;

  const inProgress = departmentComplaints.filter(
    (item) => item.status === "In Progress"
  ).length;

  const solved = departmentComplaints.filter(
    (item) => item.status === "Solved"
  ).length;

  // =====================================================
  // NAVIGATION AND CARD CLICKS
  // =====================================================

  function openComplaints(filter, page = "All Complaints") {

    setActiveFilter(filter);
    setActivePage(page);

    setSearchTerm("");
    setFilterStatus("All");

    setSidebarOpen(false);
    setMessage("");
  }

  function handleNavigation(page) {

    setActivePage(page);

    setActiveFilter(
      page === "Incident Clusters" ? "Unique" : "All"
    );

    setSearchTerm("");
    setFilterStatus("All");

    setSidebarOpen(false);
    setMessage("");
  }

  function handleTotalClick() {
    openComplaints("All");
  }

  function handleUniqueClick() {
    openComplaints("Unique", "Incident Clusters");
  }

  function handleHighPriorityClick() {
    openComplaints("High Priority", "Priority Management");
  }

  function handleSolvedClick() {
    openComplaints("Solved", "Resolution Tracking");
  }

  function handlePendingClick() {
    openComplaints("Pending", "Resolution Tracking");
  }

  function handleProgressClick() {
    openComplaints("In Progress", "Resolution Tracking");
  }

  // =====================================================
  // COMPLAINT FORM
  // =====================================================

  function handleInputChange(e) {

    const { name, value } = e.target;

    setFormData((previous) => ({
      ...previous,
      [name]: value,
    }));
  }

  async function handleSubmit(e) {

    e.preventDefault();

    if (isSubmitting) return;

    if (
      !formData.description.trim() ||
      !formData.location.trim()
    ) {

      setErrorMessage(
        "Enter a complaint description and location."
      );

      return;
    }

    setIsSubmitting(true);

    setMessage("");
    setErrorMessage("");

    const newComplaint = {

      ...formData,

      department: selectedDepartment,

      description: formData.description.trim(),

      location: formData.location.trim(),

    };

    try {

      const response = await fetch(`${API_BASE}/complaints`, {

        method: "POST",

        headers: {
          "Content-Type": "application/json",
        },

        body: JSON.stringify(newComplaint),

      });

      const result = await readApiResponse(response);

      // Refresh complaints and incidents after submission.

      const refreshed = await fetchDepartmentData();

      if (refreshed) {

        setMessage(
          result.message || "Complaint registered successfully."
        );

      } else {

        setMessage(
          "Complaint registered, but the dashboard could not refresh. Retry the connection."
        );

      }

      setFormData(emptyForm(selectedDepartment));

      setShowForm(false);

      setActivePage("All Complaints");

      setActiveFilter("All");

      setSearchTerm("");

      setFilterStatus("All");

    } catch (error) {

      console.error("Complaint submission error:", error);

      setErrorMessage(
        "Could not confirm registration. Check the backend and refresh the complaint list before submitting again."
      );

    } finally {

      setIsSubmitting(false);

    }
  }

  // =====================================================
  // FILTER ORIGINAL COMPLAINTS
  // =====================================================

  let displayedComplaints = [...departmentComplaints];

  if (activeFilter === "High Priority") {

    displayedComplaints = displayedComplaints.filter(
      isHighPriority
    );

  } else if (
    ["Pending", "In Progress", "Solved"].includes(activeFilter)
  ) {

    displayedComplaints = displayedComplaints.filter(
      (item) => item.status === activeFilter
    );

  }

  if (filterStatus !== "All") {

    displayedComplaints = displayedComplaints.filter(
      (item) => item.status === filterStatus
    );

  }

  displayedComplaints = displayedComplaints.filter(
    (item) => matchesSearch(item, searchTerm)
  );

  // =====================================================
  // DISPLAY UNIQUE INCIDENTS
  // =====================================================

  const showIncidentList =
    activePage === "Incident Clusters" ||
    activePage === "Priority Management" ||
    activeFilter === "Unique" ||
    activeFilter === "High Priority";

  // Start with all department incidents.

  let displayedIncidents = departmentIncidents.filter(
    (item) => matchesSearch(item, searchTerm)
  );

  // IMPORTANT:
  // High Priority must display unique incidents only.

  if (activeFilter === "High Priority") {

    displayedIncidents = displayedIncidents.filter((incident) => {

      const severity = getIncidentSeverity(incident);

      return severity === "High" || severity === "Critical";

    });

  }

  // Sort incidents by highest severity first.

  if (
    activePage === "Priority Management" ||
    activeFilter === "High Priority"
  ) {

    displayedIncidents.sort(

      (a, b) =>

        (priorityOrder[getIncidentSeverity(a)] || 5) -
        (priorityOrder[getIncidentSeverity(b)] || 5)

    );

  }

  // =====================================================
  // PAGE TITLES
  // =====================================================

  let pageTitle = activePage;

  if (activeFilter === "High Priority") {
    pageTitle = "High Priority Incidents";
  }

  if (activeFilter === "Unique") {
    pageTitle = "Unique Incidents";
  }

  if (activeFilter === "Pending") {
    pageTitle = "Pending Complaints";
  }

  if (activeFilter === "In Progress") {
    pageTitle = "Complaints In Progress";
  }

  if (activeFilter === "Solved") {
    pageTitle = "Solved Complaints";
  }

  // =====================================================
  // LOGIN SCREEN
  // =====================================================

  if (!isLoggedIn) {

    return (

      <div style={{

        minHeight: "100vh",

        display: "flex",

        alignItems: "center",

        justifyContent: "center",

        background:
          "linear-gradient(135deg, #101b36 0%, #172c50 50%, #234b75 100%)",

        padding: "20px",

      }}>

        <div style={{

          width: "100%",

          maxWidth: "460px",

          background: "#ffffff",

          borderRadius: "18px",

          padding: "38px",

          boxShadow: "0 25px 70px rgba(0,0,0,0.25)",

          boxSizing: "border-box",

        }}>

          <div style={{

            display: "flex",

            justifyContent: "center",

            marginBottom: "20px",

          }}>

            <div style={{

              background: "#e9efff",

              color: "#315bd6",

              width: "65px",

              height: "65px",

              borderRadius: "17px",

              display: "flex",

              alignItems: "center",

              justifyContent: "center",

            }}>

              <Layers size={34} />

            </div>

          </div>

          <div style={{
            textAlign: "center",
            marginBottom: "30px",
          }}>

            <h1 style={{

              fontSize: "28px",

              color: "#17243e",

              margin: "0 0 8px",

              fontWeight: "750",

            }}>

              ComplainSphere

            </h1>

            <p style={{

              fontSize: "11px",

              letterSpacing: "2px",

              color: "#71809a",

              fontWeight: "700",

              margin: "0 0 22px",

            }}>

              SMART PUBLIC GRIEVANCE MANAGEMENT

            </p>

            <h2 style={{

              color: "#202d45",

              fontSize: "21px",

              marginBottom: "8px",

            }}>

              Department Login

            </h2>

            <p style={{
              color: "#8290a5",
              fontSize: "14px",
            }}>

              Sign in to access your department dashboard

            </p>

          </div>

          <form onSubmit={handleLogin}>

            <label style={loginLabelStyle}>
              Select Department
            </label>

            <div style={inputWrapperStyle}>

              <Building2
                size={18}
                style={loginIconStyle}
              />

              <select

                value={selectedDepartment}

                onChange={(e) => {

                  setSelectedDepartment(e.target.value);

                  setLoginError("");

                }}

                required

                style={loginInputStyle}

              >

                <option value="">
                  Choose your department
                </option>

                {departments.map((department) => (

                  <option key={department} value={department}>

                    {department}

                  </option>

                ))}

              </select>

            </div>

            <label style={loginLabelStyle}>
              Employee ID
            </label>

            <div style={inputWrapperStyle}>

              <User
                size={18}
                style={loginIconStyle}
              />

              <input

                type="text"

                placeholder="Enter your employee ID"

                value={employeeId}

                onChange={(e) => setEmployeeId(e.target.value)}

                required

                style={loginInputStyle}

              />

            </div>

            <label style={loginLabelStyle}>
              Password
            </label>

            <div style={inputWrapperStyle}>

              <LockKeyhole
                size={18}
                style={loginIconStyle}
              />

              <input

                type="password"

                placeholder="Enter your password"

                value={password}

                onChange={(e) => setPassword(e.target.value)}

                required

                style={loginInputStyle}

              />

            </div>

            <div style={{

              display: "flex",

              justifyContent: "flex-end",

              marginBottom: "22px",

            }}>

              <button

                type="button"

                onClick={() => alert(
                  "Please contact your system administrator to reset your password."
                )}

                style={{

                  border: "none",

                  background: "transparent",

                  color: "#4266d5",

                  fontSize: "13px",

                  cursor: "pointer",

                }}

              >

                Forgot Password?

              </button>

            </div>

            {loginError && (

              <p style={{
                color: "#d93636",
                fontSize: "13px",
              }}>

                {loginError}

              </p>

            )}

            <button type="submit" style={{

              width: "100%",

              height: "49px",

              background: "#315bd6",

              color: "#ffffff",

              border: "none",

              borderRadius: "9px",

              fontSize: "15px",

              fontWeight: "700",

              cursor: "pointer",

            }}>

              Login to Dashboard →

            </button>

          </form>

          <div style={{

            marginTop: "27px",

            paddingTop: "19px",

            borderTop: "1px solid #edf0f5",

            textAlign: "center",

          }}>

            <p style={{
              color: "#8b96a8",
              fontSize: "12px",
            }}>

              Demo login — credentials are not verified

            </p>

          </div>

        </div>

      </div>

    );

  }

  // =====================================================
  // DASHBOARD
  // =====================================================

  return (

    <div className="app-container">

      <aside className={`sidebar ${sidebarOpen ? "sidebar-open" : ""}`}>

        <div className="brand">

          <div className="brand-icon">
            <Layers size={25} />
          </div>

          <div>

            <h2>ComplainSphere</h2>

            <span>SMART GRIEVANCE SYSTEM</span>

          </div>

          <button
            className="mobile-close"
            onClick={() => setSidebarOpen(false)}
          >

            <X size={20} />

          </button>

        </div>

        <div className="department-box">

          <div className="department-icon">
            <Building2 size={21} />
          </div>

          <div>

            <span>ACTIVE DEPARTMENT</span>

            <h4>{selectedDepartment}</h4>

          </div>

          <ChevronDown size={16} />

        </div>

        <p className="menu-heading">
          MAIN MENU
        </p>

        <nav className="navigation">

          {navigation.map((item) => {

            const Icon = item.icon;

            return (

              <button

                key={item.name}

                className={
                  activePage === item.name
                    ? "nav-item active"
                    : "nav-item"
                }

                onClick={() => handleNavigation(item.name)}

              >

                <Icon size={19} />

                <span>{item.name}</span>

              </button>

            );

          })}

        </nav>

        <p className="menu-heading management-heading">
          MANAGEMENT
        </p>

        <nav className="navigation">

          <button

            className={
              activePage === "Department Officers"
                ? "nav-item active"
                : "nav-item"
            }

            onClick={() => handleNavigation("Department Officers")}

          >

            <Users size={19} />

            <span>Department Officers</span>

          </button>

          <button

            className={
              activePage === "Settings"
                ? "nav-item active"
                : "nav-item"
            }

            onClick={() => handleNavigation("Settings")}

          >

            <Settings size={19} />

            <span>Settings</span>

          </button>

        </nav>

        <div className="sidebar-bottom">

          <div className="user-profile">

            <div className="avatar">MO</div>

            <div className="user-info">

              <h4>Department Officer</h4>

              <span>{employeeId}</span>

            </div>

            <MoreHorizontal size={20} />

          </div>

          <button

            className="logout-button"

            onClick={handleLogout}

            disabled={isSubmitting}

          >

            <LogOut size={18} />

            Logout

          </button>

        </div>

      </aside>

      <main className="main-content">

        <header className="topbar">

          <div className="topbar-left">

            <button
              className="menu-toggle"
              onClick={() => setSidebarOpen(true)}
            >

              <Menu size={23} />

            </button>

            <div>

              <p className="breadcrumb">

                {selectedDepartment} / <span>{pageTitle}</span>

              </p>

              <h2>{pageTitle}</h2>

            </div>

          </div>

          <div className="topbar-right">

            <div className="search-box">

              <Search size={18} />

              <input

                type="text"

                placeholder="Search complaints..."

                value={searchTerm}

                onChange={(e) => {

                  setSearchTerm(e.target.value);

                  if (activePage === "Overview") {

                    setActivePage("All Complaints");

                    setActiveFilter("All");

                    setFilterStatus("All");

                  }

                }}

              />

            </div>

            <button

              className="notification-button"

              title="View pending complaints"

              onClick={handlePendingClick}

            >

              <Bell size={20} />

              <span></span>

            </button>

            <div className="top-avatar">MO</div>

          </div>

        </header>

        <div className="dashboard-content">

          {isLoading && (

            <p role="status">
              Loading department data from Flask...
            </p>

          )}

          {errorMessage && (

            <div role="alert" style={{

              background: "#fff0f0",

              color: "#b42318",

              padding: "14px",

              borderRadius: "8px",

              marginBottom: "16px",

            }}>

              {errorMessage}

              {!backendConnected && (

                <button

                  className="view-all-button"

                  disabled={isLoading || isSubmitting}

                  onClick={() => fetchDepartmentData()}

                  style={{ marginLeft: "12px" }}

                >

                  Retry connection

                </button>

              )}

            </div>

          )}

          {message && (

            <div role="status" style={{

              padding: "13px 17px",

              background: "#e8f8f1",

              color: "#159c70",

              borderRadius: "8px",

              marginBottom: "20px",

              fontSize: "12px",

              fontWeight: "600",

            }}>

              {message}

            </div>

          )}

          {/* =================================================
              OVERVIEW PAGE
          ================================================= */}

          {activePage === "Overview" && (

            <>

              <div className="welcome-section">

                <div>

                  <p className="welcome-date">
                    DEPARTMENT CONTROL PANEL
                  </p>

                  <h1>Welcome, Officer 👋</h1>

                  <p>
                    Here's what's happening with your department's complaints.
                  </p>

                  <p style={{

                    color: "#526b9c",

                    fontWeight: "600",

                    marginTop: "8px",

                  }}>

                    <Building2
                      size={15}
                      style={{
                        verticalAlign: "middle",
                        marginRight: "6px",
                      }}
                    />

                    {selectedDepartment} Department

                  </p>

                </div>

                <button

                  className="primary-button"

                  disabled={!backendConnected || isLoading}

                  onClick={() => {

                    setMessage("");

                    setErrorMessage("");

                    setShowForm(true);

                  }}

                >

                  <Plus size={19} />

                  Note a Complaint

                </button>

              </div>

              {backendConnected && !isLoading && (

                <>

                  <div className="stats-grid">

                    {[

                      {

                        label: "TOTAL RECEIVED",

                        value: totalComplaints,

                        detail: "Original complaints registered",

                        icon: FileText,

                        color: "blue",

                        click: handleTotalClick,

                      },

                      {

                        label: "UNIQUE INCIDENTS",

                        value: uniqueIncidents,

                        detail: "After duplicate identification",

                        icon: Layers,

                        color: "purple",

                        click: handleUniqueClick,

                      },

                      {

                        label: "HIGH PRIORITY",

                        value: highPriority,

                        detail: "Unique high and critical incidents",

                        icon: AlertTriangle,

                        color: "red",

                        click: handleHighPriorityClick,

                      },

                      {

                        label: "SOLVED",

                        value: solved,

                        detail: "Closed complaints",

                        icon: CheckCircle,

                        color: "green",

                        click: handleSolvedClick,

                      },

                    ].map((card) => {

                      const Icon = card.icon;

                      return (

                        <button

                          key={card.label}

                          className="stat-card"

                          style={{
                            textAlign: "left",
                            cursor: "pointer",
                          }}

                          onClick={card.click}

                        >

                          <div className="stat-top">

                            <div className={`stat-icon ${card.color}`}>

                              <Icon size={21} />

                            </div>

                            <span className="stat-label">
                              {card.label}
                            </span>

                          </div>

                          <h2>{card.value}</h2>

                          <p>{card.detail}</p>

                        </button>

                      );

                    })}

                  </div>

                  <div className="section-title">

                    <div>

                      <h2>Complaint Overview</h2>

                      <p>
                        Current status of department complaints
                      </p>

                    </div>

                  </div>

                  <div className="status-grid">

                    {[

                      {

                        label: "Pending",

                        value: pending,

                        icon: Hourglass,

                        color: "orange",

                        click: handlePendingClick,

                      },

                      {

                        label: "In Progress",

                        value: inProgress,

                        icon: Clock,

                        color: "blue",

                        click: handleProgressClick,

                      },

                      {

                        label: "Solved",

                        value: solved,

                        icon: ShieldCheck,

                        color: "green",

                        click: handleSolvedClick,

                      },

                    ].map((card) => {

                      const Icon = card.icon;

                      return (

                        <button

                          key={card.label}

                          className="status-card"

                          style={{
                            textAlign: "left",
                            cursor: "pointer",
                          }}

                          onClick={card.click}

                        >

                          <div className={`status-icon ${card.color}`}>

                            <Icon size={21} />

                          </div>

                          <div>

                            <h3>{card.value}</h3>

                            <p>{card.label}</p>

                          </div>

                        </button>

                      );

                    })}

                  </div>

                </>

              )}

            </>

          )}

          {/* =================================================
              COMPLAINT AND INCIDENT PAGES
          ================================================= */}

          {[

            "All Complaints",

            "Priority Management",

            "Resolution Tracking",

            "Incident Clusters",

          ].includes(activePage) && (

            <div className="complaints-section">

              <div className="section-title">

                <div>

                  <h2>{pageTitle}</h2>

                  <p>

                    {showIncidentList

                      ? "One row per unique incident identified by the AI."

                      : "View complaints received by your department."

                    }

                  </p>

                </div>

                <button

                  className="view-all-button"

                  onClick={() => handleNavigation("Overview")}

                >

                  ← Back to Overview

                </button>

              </div>

              <div className="table-controls">

                <div className="table-search">

                  <Search size={17} />

                  <input

                    placeholder="Search by ID, location or description"

                    value={searchTerm}

                    onChange={(e) => setSearchTerm(e.target.value)}

                  />

                </div>

                {!showIncidentList && (

                  <div className="filter-box">

                    <Filter size={17} />

                    <select

                      value={filterStatus}

                      onChange={(e) => setFilterStatus(e.target.value)}

                    >

                      <option value="All">All Status</option>

                      <option value="Pending">Pending</option>

                      <option value="In Progress">In Progress</option>

                      <option value="Verification Pending">
                        Verification Pending
                      </option>

                      <option value="Solved">Solved</option>

                    </select>

                  </div>

                )}

              </div>

              {backendConnected && !isLoading && (

                <>

                  <div className="table-wrapper">

                    <table>

                      {/* =====================================
                          UNIQUE INCIDENT TABLE
                      ===================================== */}

                      {showIncidentList ? (

                        <>

                          <thead>

                            <tr>

                              <th>INCIDENT ID</th>

                              <th>DESCRIPTION</th>

                              <th>CATEGORY</th>

                              <th>LOCATION</th>

                              <th>COMPLAINTS</th>

                              <th>HIGHEST SEVERITY</th>

                            </tr>

                          </thead>

                          <tbody>

                            {displayedIncidents.length ? (

                              displayedIncidents.map((incident) => (

                                <tr key={incident.incident_id}>

                                  <td className="complaint-id">

                                    {incident.incident_id}

                                  </td>

                                  <td className="description-cell">

                                    {incident.representative_description}

                                  </td>

                                  <td>

                                    <span className="category-tag">

                                      {incident.category}

                                    </span>

                                  </td>

                                  <td>

                                    <span className="location-cell">

                                      <MapPin size={14} />

                                      {incident.location}

                                    </span>

                                  </td>

                                  <td>

                                    {incident.complaint_count}

                                  </td>

                                  <td>

                                    <span
                                      className={`severity ${getIncidentSeverity(incident).toLowerCase()}`}
                                    >

                                      {getIncidentSeverity(incident)}

                                    </span>

                                  </td>

                                </tr>

                              ))

                            ) : (

                              <tr>

                                <td
                                  colSpan="6"
                                  className="empty-message"
                                >

                                  No incidents found.

                                </td>

                              </tr>

                            )}

                          </tbody>

                        </>

                      ) : (

                        /* =====================================
                           ORIGINAL COMPLAINT TABLE
                        ===================================== */

                        <>

                          <thead>

                            <tr>

                              <th>COMPLAINT ID</th>

                              <th>INCIDENT ID</th>

                              <th>DESCRIPTION</th>

                              <th>CATEGORY</th>

                              <th>LOCATION</th>

                              <th>DATE</th>

                              <th>SEVERITY</th>

                              <th>STATUS</th>

                            </tr>

                          </thead>

                          <tbody>

                            {displayedComplaints.length ? (

                              displayedComplaints.map((complaint) => (

                                <tr key={complaint.id}>

                                  <td className="complaint-id">

                                    {complaint.id}

                                  </td>

                                  <td>

                                    {complaint.incident_id || "—"}

                                  </td>

                                  <td className="description-cell">

                                    {complaint.description}

                                  </td>

                                  <td>

                                    <span className="category-tag">

                                      {complaint.category}

                                    </span>

                                  </td>

                                  <td>

                                    <span className="location-cell">

                                      <MapPin size={14} />

                                      {complaint.location}

                                    </span>

                                  </td>

                                  <td>

                                    {complaint.date || "N/A"}

                                  </td>

                                  <td>

                                    <span className={`severity ${(complaint.severity || "Medium").toLowerCase()}`}>

                                      {complaint.severity}

                                    </span>

                                  </td>

                                  <td>

                                    <span className={`status ${(complaint.status || "Pending").toLowerCase().replaceAll(" ", "-")}`}>

                                      {complaint.status || "Pending"}

                                    </span>

                                  </td>

                                </tr>

                              ))

                            ) : (

                              <tr>

                                <td
                                  colSpan="8"
                                  className="empty-message"
                                >

                                  No complaints found.

                                </td>

                              </tr>

                            )}

                          </tbody>

                        </>

                      )}

                    </table>

                  </div>

                  <div className="table-footer">

                    {showIncidentList

                      ? `Showing ${displayedIncidents.length} unique incidents`

                      : `Showing ${displayedComplaints.length} complaints`

                    }

                  </div>

                </>

              )}

            </div>

          )}

          {/* =================================================
              DEPARTMENT OFFICERS
          ================================================= */}

          {activePage === "Department Officers" && (

            <div className="complaints-section">

              <div className="section-title">

                <div>

                  <h2>Department Officers</h2>

                  <p>
                    Officer information for {selectedDepartment}.
                  </p>

                </div>

              </div>

              <p>Officer management is not connected yet.</p>

            </div>

          )}

          {/* =================================================
              SETTINGS
          ================================================= */}

          {activePage === "Settings" && (

            <div className="complaints-section">

              <div className="section-title">

                <div>

                  <h2>Department Settings</h2>

                  <p>
                    Department configuration and account details.
                  </p>

                </div>

              </div>

              <div style={{
                lineHeight: "2",
                fontSize: "13px",
              }}>

                <p>
                  <strong>Department:</strong> {selectedDepartment}
                </p>

                <p>
                  <strong>Employee ID:</strong> {employeeId}
                </p>

                <p>
                  <strong>Account Type:</strong> Department Officer
                </p>

                <p>
                  <strong>Backend:</strong>{" "}
                  {backendConnected ? "Connected" : "Disconnected"}
                </p>

              </div>

            </div>

          )}

          {/* =================================================
              AI BANNER
          ================================================= */}

          {activePage === "Overview" && backendConnected && (

            <div className="ai-banner">

              <div className="ai-banner-icon">

                <Layers size={25} />

              </div>

              <div>

                <h3>Intelligent Duplicate Detection</h3>

                <p>

                  Flask compares complaint descriptions, categories and locations
                  to group reports that may describe the same incident.

                </p>

              </div>

              <span className="coming-soon">
                AI CONNECTED
              </span>

            </div>

          )}

          <footer>

            © 2026 ComplainSphere. Smart Public Grievance Management.

          </footer>

        </div>

      </main>

      {/* =====================================================
          COMPLAINT REGISTRATION MODAL
      ===================================================== */}

      {showForm && (

        <div className="modal-overlay">

          <div className="complaint-modal">

            <div className="modal-header">

              <div>

                <h2>Register New Complaint</h2>

                <p>
                  Enter the details of the citizen's complaint.
                </p>

              </div>

              <button

                className="close-button"

                onClick={() => setShowForm(false)}

                disabled={isSubmitting}

                type="button"

              >

                <X size={21} />

              </button>

            </div>

            <form onSubmit={handleSubmit}>

              <label>Complaint Description</label>

              <textarea

                name="description"

                placeholder="Describe the issue reported by the citizen..."

                value={formData.description}

                onChange={handleInputChange}

                required

              />

              <label>Location</label>

              <input

                type="text"

                name="location"

                placeholder="Enter area, street or landmark"

                value={formData.location}

                onChange={handleInputChange}

                required

              />

              <div className="form-row">

                <div>

                  <label>Incident Date</label>

                  <input

                    type="date"

                    name="date"

                    value={formData.date}

                    onChange={handleInputChange}

                    required

                  />

                </div>

                <div>

                  <label>Incident Time</label>

                  <input

                    type="time"

                    name="time"

                    value={formData.time}

                    onChange={handleInputChange}

                    required

                  />

                </div>

              </div>

              <div className="form-row">

                <div>

                  <label>Category</label>

                  <select

                    name="category"

                    value={formData.category}

                    onChange={handleInputChange}

                    required

                  >

                    {(departmentCategories[selectedDepartment] || []).map(
                      (category) => (

                        <option key={category} value={category}>

                          {category}

                        </option>

                      )
                    )}

                  </select>

                </div>

                <div>

                  <label>Severity</label>

                  <select

                    name="severity"

                    value={formData.severity}

                    onChange={handleInputChange}

                  >

                    <option>Low</option>

                    <option>Medium</option>

                    <option>High</option>

                    <option>Critical</option>

                  </select>

                </div>

              </div>

              <div className="form-note">

                <AlertTriangle size={17} />

                The complaint will initially be registered as Pending.

              </div>

              {errorMessage && (

                <p role="alert" style={{
                  color: "#b42318",
                }}>

                  {errorMessage}

                </p>

              )}

              <div className="modal-actions">

                <button

                  type="button"

                  className="cancel-button"

                  disabled={isSubmitting}

                  onClick={() => setShowForm(false)}

                >

                  Cancel

                </button>

                <button

                  type="submit"

                  className="primary-button"

                  disabled={isSubmitting}

                >

                  <Plus size={18} />

                  {isSubmitting
                    ? "Submitting..."
                    : "Register Complaint"
                  }

                </button>

              </div>

            </form>

          </div>

        </div>

      )}

    </div>

  );

}

// =====================================================
// LOGIN STYLES
// =====================================================

const loginLabelStyle = {

  display: "block",

  fontSize: "13px",

  fontWeight: "650",

  color: "#34415a",

  marginBottom: "9px",

};

const inputWrapperStyle = {

  position: "relative",

  marginBottom: "20px",

};

const loginIconStyle = {

  position: "absolute",

  left: "14px",

  top: "15px",

  color: "#8190a8",

  pointerEvents: "none",

};

const loginInputStyle = {

  width: "100%",

  height: "49px",

  padding: "0 42px",

  border: "1px solid #dce3ef",

  borderRadius: "9px",

  outline: "none",

  fontSize: "14px",

  boxSizing: "border-box",

  background: "#ffffff",

  color: "#34415a",

};

export default App;