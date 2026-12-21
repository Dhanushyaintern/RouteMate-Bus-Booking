
import React, { useEffect, useMemo, useState } from "react";
import {
  LayoutDashboard, Bus, Ticket, Users, LogOut, Plus,
  Search, Menu, X, Trash2, Pencil, RefreshCw
} from "lucide-react";

const API = "http://localhost:5000/api";

const money = value =>
  "₹" + Number(value || 0).toLocaleString("en-IN");

const today = () => {
  const date = new Date();
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60000)
    .toISOString().split("T")[0];
};

const readUser = () => {
  try {
    return JSON.parse(localStorage.getItem("bb_user") || "null");
  } catch {
    return null;
  }
};

async function api(path, options = {}, token = "") {
  const response = await fetch(API + path, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {})
    }
  });

  const result = await response.json().catch(() => ({}));

  if (response.status === 401) {
    throw new Error("Invalid or expired login session. Please sign in again.");
  }

  if (!response.ok) {
    throw new Error(result.message || "Request failed");
  }

  return result;
}

function App() {
  const [token, setToken] = useState(
    localStorage.getItem("bb_token") || ""
  );

  const [me, setMe] = useState(readUser);

  const [page, setPage] = useState("Dashboard");
  const [data, setData] = useState([]);
  const [stats, setStats] = useState({});
  const [buses, setBuses] = useState([]);
  const [allBookings, setAllBookings] = useState([]);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [query, setQuery] = useState("");

  const [modal, setModal] = useState("");
  const [edit, setEdit] = useState(null);
  const [mobile, setMobile] = useState(false);
  const [form, setForm] = useState({});

  const logout = () => {
    localStorage.removeItem("bb_token");
    localStorage.removeItem("bb_user");
    setToken("");
    setMe(null);
    setData([]);
    setBuses([]);
    setAllBookings([]);
  };

  async function load() {
    if (!token) return;

    setBusy(true);
    setError("");

    try {
      const [busList, bookingList] = await Promise.all([
        api("/buses", {}, token),
        api("/bookings", {}, token)
      ]);

      setBuses(Array.isArray(busList) ? busList : []);
      setAllBookings(Array.isArray(bookingList) ? bookingList : []);

      if (page === "Dashboard") {
        const result = await api("/dashboard", {}, token);

        setStats({
          buses: result.totalBuses,
          bookings: result.totalBookings,
          users: result.totalUsers,
          staff: result.totalStaff,
          revenue: result.revenue
        });

        setData([]);
      }

      if (page === "Buses") {
        setData(busList);
      }

      if (page === "Bookings") {
        setData(bookingList);
      }

      if (page === "Users") {
        const users = await api("/users", {}, token);
        setData(users.filter(user => user.role === "user"));
      }

      if (page === "Staff") {
        setData(await api("/staff", {}, token));
      }

    } catch (err) {
      setError(err.message);

      if (err.message.includes("expired login session")) {
        logout();
      }
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    load();
  }, [token, page]);

  const open = (kind, item = null) => {
    setError("");
    setEdit(item);

    if (kind === "booking") {
      setForm({
        passengerName: "",
        passengerEmail: "",
        passengerPhone: "",
        bus: "",
        from: "",
        to: "",
        journeyDate: today(),
        seatNumber: "",
        amount: ""
      });
    } else {
      setForm(item ? { ...item } : {
        busType: "AC Sleeper",
        totalSeats: 40,
        status: "Active"
      });
    }

    setModal(kind);
  };

  const save = async event => {
    event.preventDefault();
    setError("");

    try {
      let path = "";
      let method = "POST";
      let body = { ...form };

      if (modal === "bus") {
        path = edit ? `/buses/${edit._id}` : "/buses";
        method = edit ? "PUT" : "POST";

        body.fare = Number(body.fare);
        body.totalSeats = Number(body.totalSeats);

        if (body.fare < 0 || body.totalSeats < 1) {
          throw new Error("Enter a valid fare and seat count.");
        }
      }

      if (modal === "booking") {
        const selectedBus = buses.find(
          bus => bus._id === form.bus
        );

        if (!selectedBus) {
          throw new Error("Please select a bus.");
        }

        if (!form.journeyDate || !form.seatNumber) {
          throw new Error("Please select travel date and seat.");
        }

        const seat = String(form.seatNumber);

        const occupied = allBookings.some(booking =>
          String(booking.busNumber) === String(selectedBus.busNumber) &&
          booking.journeyDate === form.journeyDate &&
          String(booking.seatNumber) === seat &&
          booking.status !== "Cancelled"
        );

        if (occupied) {
          throw new Error("This seat is already booked. Select another seat.");
        }

        const seatNumber = Number(seat);

        if (
          !Number.isInteger(seatNumber) ||
          seatNumber < 1 ||
          seatNumber > Number(selectedBus.totalSeats)
        ) {
          throw new Error("Invalid seat number.");
        }

        body = {
          passengerName: form.passengerName.trim(),
          passengerEmail: form.passengerEmail.trim(),
          passengerPhone: form.passengerPhone.trim(),
          busName: selectedBus.busName,
          busNumber: selectedBus.busNumber,
          from: selectedBus.from,
          to: selectedBus.to,
          journeyDate: form.journeyDate,
          seatNumber: seat,
          amount: Number(selectedBus.fare),
          status: "Confirmed",
          paymentStatus: "Pending"
        };

        path = "/bookings";
      }

      if (modal === "staff") {
        body.role = "staff";
        path = "/auth/register";
      }

      await api(path, {
        method,
        body: JSON.stringify(body)
      }, token);

      setModal("");
      setNotice(
        modal === "booking"
          ? "Booking saved successfully. Fare calculated from selected bus."
          : "Saved successfully."
      );

      await load();

    } catch (err) {
      setError(err.message);
    }
  };

  const del = async path => {
    if (!window.confirm("Are you sure you want to delete this record?")) {
      return;
    }

    try {
      await api(path, { method: "DELETE" }, token);
      setNotice("Record deleted successfully.");
      await load();
    } catch (err) {
      setError(err.message);
    }
  };

  const updateBookingStatus = async (id, status) => {
    try {
      await api(`/bookings/${id}`, {
        method: "PUT",
        body: JSON.stringify({ status })
      }, token);

      setNotice("Booking status updated.");
      await load();
    } catch (err) {
      setError(err.message);
    }
  };

  const nav = [
    ["Dashboard", LayoutDashboard],
    ["Buses", Bus],
    ["Bookings", Ticket],
    ...(me?.role === "admin"
      ? [["Users", Users], ["Staff", Users]]
      : [])
  ];

  const filtered = data.filter(item =>
    JSON.stringify(item)
      .toLowerCase()
      .includes(query.toLowerCase())
  );

  const canEdit = ["admin", "staff"].includes(me?.role);

  const columns = {
    Buses: [
      "busName", "busNumber", "from", "to",
      "busType", "fare", "totalSeats", "status"
    ],
    Bookings: [
      "passengerName", "busName", "from", "to",
      "journeyDate", "seatNumber", "amount",
      "status", "paymentStatus"
    ],
    Users: ["name", "username", "email", "role"],
    Staff: ["name", "username", "email", "role"]
  };

  const get = (object, path) =>
    path.split(".").reduce((value, key) => value?.[key], object);

  if (!token) {
    return (
      <Auth
        onDone={(newToken, user) => {
          localStorage.setItem("bb_token", newToken);
          localStorage.setItem("bb_user", JSON.stringify(user));
          setToken(newToken);
          setMe(user);
        }}
      />
    );
  }

  return (
    <div className="shell">

      <aside className={`sidebar ${mobile ? "show" : ""}`}>
        <div className="brand">
          <span className="brand-icon">R</span>
          <span>
            Route<span className="accent">Mate</span>
            <small>BUS MANAGEMENT</small>
          </span>
          <button className="close-nav" onClick={() => setMobile(false)}>
            <X />
          </button>
        </div>

        <div className="nav-label">WORKSPACE</div>

        {nav.map(([name, Icon]) => (
          <button
            key={name}
            className={`nav ${page === name ? "active" : ""}`}
            onClick={() => {
              setPage(name);
              setMobile(false);
              setQuery("");
            }}
          >
            <Icon size={18} />
            {name}
          </button>
        ))}

        <div className="side-bottom">
          <div className="profile">
            <div className="avatar">
              {me?.name?.[0]?.toUpperCase() || "U"}
            </div>
            <div>
              <b>{me?.name || "User"}</b>
              <small>{me?.role || "user"}</small>
            </div>
          </div>

          <button className="nav" onClick={logout}>
            <LogOut size={18} />
            Sign out
          </button>
        </div>
      </aside>

      <main className="main">

        <header>
          <button className="hamb" onClick={() => setMobile(true)}>
            <Menu />
          </button>

          <div>
            <div className="crumb">
              WORKSPACE / <b>{page.toUpperCase()}</b>
            </div>
            <h1>{page}</h1>
          </div>

          <div className="header-right">
            <span className="live-dot"></span>
            System online
            <div className="avatar">
              {me?.name?.[0]?.toUpperCase() || "U"}
            </div>
          </div>
        </header>

        {error && (
          <div className="alert error">
            {error}
            <button onClick={() => setError("")}>×</button>
          </div>
        )}

        {notice && (
          <div className="alert success">
            {notice}
            <button onClick={() => setNotice("")}>×</button>
          </div>
        )}

        {page === "Dashboard" ? (
          <>
            <div className="welcome">
              <div>
                <span className="eyebrow">OVERVIEW</span>
                <h2>Good day, {me?.name?.split(" ")[0]} 👋</h2>
                <p>Here's what's happening across your bus network today.</p>
              </div>

              <button className="outline" onClick={load}>
                <RefreshCw size={16} />
                Refresh data
              </button>
            </div>

            <div className="stat-grid">
              {[
                ["Total buses", stats.buses, Bus],
                ["Total bookings", stats.bookings, Ticket],
                ["Registered users", stats.users, Users],
                ["Staff members", stats.staff, Users],
                ["Collected revenue", money(stats.revenue), Ticket]
              ].map(([label, value, Icon]) => (
                <div className="stat" key={label}>
                  <div className="stat-top">
                    <span>{label}</span>
                    <Icon size={19} />
                  </div>
                  <strong>{value ?? "—"}</strong>
                  <small>All time</small>
                </div>
              ))}
            </div>

            <div className="panel quick">
              <div>
                <h3>Manage your network</h3>
                <p>Manage buses and passenger bookings.</p>
              </div>

              <div className="quick-actions">
                {me?.role === "admin" && (
                  <button onClick={() => open("bus")}>
                    <Plus size={16} /> Add bus
                  </button>
                )}
                <button onClick={() => setPage("Bookings")}>
                  <Ticket size={16} /> View bookings
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="panel">
            <div className="panel-head">
              <div>
                <h3>{page} overview</h3>
                <p>Manage and review your {page.toLowerCase()}.</p>
              </div>

              <div className="tools">
                <div className="search">
                  <Search size={16} />
                  <input
                    value={query}
                    onChange={event => setQuery(event.target.value)}
                    placeholder="Search records..."
                  />
                </div>

                {(
                  (page === "Buses" && me?.role === "admin") ||
                  (page === "Bookings" &&
                    ["admin", "staff", "user"].includes(me?.role)) ||
                  (page === "Staff" && me?.role === "admin")
                ) && (
                  <button
                    className="primary"
                    onClick={() => open(
                      page === "Buses" ? "bus" :
                      page === "Bookings" ? "booking" : "staff"
                    )}
                  >
                    <Plus size={16} />
                    Add new
                  </button>
                )}
              </div>
            </div>

            {busy ? (
              <div className="empty">Loading records...</div>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      {(columns[page] || []).map(column => (
                        <th key={column}>
                          {column.replace("_", " ").toUpperCase()}
                        </th>
                      ))}
                      <th>ACTIONS</th>
                    </tr>
                  </thead>

                  <tbody>
                    {filtered.map((item, index) => (
                      <tr key={item._id || index}>
                        {(columns[page] || []).map(column => (
                          <td key={column}>
                            {["fare", "amount"].includes(column)
                              ? money(get(item, column))
                              : String(get(item, column) ?? "—")}
                          </td>
                        ))}

                        <td>
                          <div className="actions">

                            {page === "Buses" &&
                              me?.role === "admin" && (
                                <>
                                  <button
                                    className="icon-btn"
                                    onClick={() => open("bus", item)}
                                    title="Edit bus"
                                  >
                                    <Pencil size={15} />
                                  </button>

                                  <button
                                    className="icon-btn danger"
                                    onClick={() => del(`/buses/${item._id}`)}
                                    title="Delete bus"
                                  >
                                    <Trash2 size={15} />
                                  </button>
                                </>
                              )}

                            {page === "Bookings" && canEdit && (
                              <select
                                className="status-select"
                                value={item.status || "Confirmed"}
                                onChange={event =>
                                  updateBookingStatus(
                                    item._id,
                                    event.target.value
                                  )
                                }
                              >
                                <option>Confirmed</option>
                                <option>Pending</option>
                                <option>Cancelled</option>
                              </select>
                            )}

                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {!filtered.length && (
                  <div className="empty">
                    No records found.
                    {page === "Buses"
                      ? " Check your MongoDB buses collection."
                      : " Add a record to get started."}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        <footer>
          © 2026 RouteMate · Bus Booking Management System
        </footer>
      </main>

      {modal && (
        <div
          className="overlay"
          onMouseDown={event =>
            event.target === event.currentTarget && setModal("")
          }
        >
          <form className="modal" onSubmit={save}>
            <div className="modal-head">
              <div>
                <span className="eyebrow">RECORD DETAILS</span>
                <h2>{edit ? "Edit" : "Add"} {modal}</h2>
              </div>

              <button
                type="button"
                className="icon-btn"
                onClick={() => setModal("")}
              >
                <X />
              </button>
            </div>

            {modal === "bus" && (
              <>
                <Field label="Bus name" name="busName" form={form} set={setForm} required />
                <Field label="Bus number" name="busNumber" form={form} set={setForm} required />
                <Field label="Bus type" name="busType" form={form} set={setForm} />

                <div className="two">
                  <Field label="From" name="from" form={form} set={setForm} required />
                  <Field label="To" name="to" form={form} set={setForm} required />
                </div>

                <div className="two">
                  <Field label="Departure" name="departureTime" form={form} set={setForm} type="time" />
                  <Field label="Arrival" name="arrivalTime" form={form} set={setForm} type="time" />
                </div>

                <div className="two">
                  <Field label="Fare (₹)" name="fare" form={form} set={setForm} type="number" required />
                  <Field label="Total seats" name="totalSeats" form={form} set={setForm} type="number" required />
                </div>

                <Field
                  label="Status"
                  name="status"
                  form={form}
                  set={setForm}
                  options={["Active", "Inactive"]}
                />
              </>
            )}

            {modal === "booking" && (
              <BookingForm
                form={form}
                setForm={setForm}
                buses={buses}
                bookings={allBookings}
              />
            )}

            {modal === "staff" && (
              <>
                <Field label="Staff name" name="name" form={form} set={setForm} required />
                <Field label="Username" name="username" form={form} set={setForm} required />
                <Field label="Email" name="email" form={form} set={setForm} type="email" required />
                <Field label="Temporary password" name="password" form={form} set={setForm} type="password" required />
              </>
            )}

            <div className="modal-actions">
              <button
                type="button"
                className="outline"
                onClick={() => setModal("")}
              >
                Cancel
              </button>

              <button className="primary" disabled={busy}>
                Save record
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

function BookingForm({ form, setForm, buses, bookings }) {
  const selectedBus = buses.find(bus => bus._id === form.bus);

  const occupiedSeats = useMemo(() => {
    if (!selectedBus || !form.journeyDate) return [];

    return bookings
      .filter(booking =>
        String(booking.busNumber) === String(selectedBus.busNumber) &&
        booking.journeyDate === form.journeyDate &&
        booking.status !== "Cancelled"
      )
      .map(booking => String(booking.seatNumber));
  }, [selectedBus, form.journeyDate, bookings]);

  const availableSeats = selectedBus
    ? Array.from(
        { length: Number(selectedBus.totalSeats || 0) },
        (_, index) => String(index + 1)
      ).filter(seat => !occupiedSeats.includes(seat))
    : [];

  useEffect(() => {
    if (!selectedBus) return;

    setForm(current => ({
      ...current,
      from: selectedBus.from,
      to: selectedBus.to,
      amount: selectedBus.fare,
      seatNumber: ""
    }));
  }, [form.bus, selectedBus?._id]);

  return (
    <>
      <Field
        label="Passenger name"
        name="passengerName"
        form={form}
        set={setForm}
        required
      />

      <Field
        label="Passenger email"
        name="passengerEmail"
        form={form}
        set={setForm}
        type="email"
        required
      />

      <Field
        label="Phone"
        name="passengerPhone"
        form={form}
        set={setForm}
        required
      />

      <label className="field">
        Select bus

        <select
          required
          value={form.bus || ""}
          onChange={event =>
            setForm(current => ({
              ...current,
              bus: event.target.value,
              seatNumber: ""
            }))
          }
        >
          <option value="">Choose bus</option>

          {buses
            .filter(bus => bus.status === "Active")
            .map(bus => (
              <option key={bus._id} value={bus._id}>
                {bus.busName} · {bus.busNumber}
              </option>
            ))}
        </select>
      </label>

      <div className="two">
        <Field
          label="From"
          name="from"
          form={form}
          set={setForm}
          required
        />

        <Field
          label="To"
          name="to"
          form={form}
          set={setForm}
          required
        />
      </div>

      <Field
        label="Travel date"
        name="journeyDate"
        form={form}
        set={setForm}
        type="date"
        required
        min={today()}
      />

      <label className="field">
        Available seats

        <select
          required
          value={form.seatNumber || ""}
          disabled={!selectedBus || !form.journeyDate}
          onChange={event =>
            setForm(current => ({
              ...current,
              seatNumber: event.target.value
            }))
          }
        >
          <option value="">
            {!selectedBus
              ? "Select a bus first"
              : !form.journeyDate
              ? "Select travel date first"
              : availableSeats.length
              ? "Choose available seat"
              : "No seats available"}
          </option>

          {availableSeats.map(seat => (
            <option key={seat} value={seat}>
              Seat {seat}
            </option>
          ))}
        </select>
      </label>

      <div className="field">
        Amount (₹)

        <div className="fare-display">
          {selectedBus
            ? money(selectedBus.fare)
            : "Select a bus to see fare"}
        </div>
      </div>

      {selectedBus && (
        <div className="seat-info">
          <span>Total seats: {selectedBus.totalSeats}</span>
          <span>Booked: {occupiedSeats.length}</span>
          <span>Available: {availableSeats.length}</span>
        </div>
      )}
    </>
  );
}

function Field({
  label,
  name,
  form,
  set,
  type = "text",
  required,
  options,
  min
}) {
  return (
    <label className="field">
      {label}

      {options ? (
        <select
          value={form[name] ?? options[0]}
          onChange={event =>
            set(current => ({
              ...current,
              [name]: event.target.value
            }))
          }
        >
          {options.map(option => (
            <option key={option}>{option}</option>
          ))}
        </select>
      ) : (
        <input
          type={type}
          required={required}
          min={min ?? (type === "number" ? "0" : undefined)}
          value={form[name] ?? ""}
          onChange={event =>
            set(current => ({
              ...current,
              [name]: event.target.value
            }))
          }
        />
      )}
    </label>
  );
}

function Auth({ onDone }) {
  const [mode, setMode] = useState("login");
  const [form, setForm] = useState({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async event => {
    event.preventDefault();
    setBusy(true);
    setError("");

    try {
      const result = await api(
        `/auth/${mode}`,
        {
          method: "POST",
          body: JSON.stringify(form)
        }
      );

      if (mode === "register") {
        setMode("login");
        setForm({
          email: form.email,
          password: ""
        });
        setError("Registration successful. Please sign in.");
      } else {
        onDone(result.token, result.user);
      }

    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-screen">
      <div className="auth-art">
        <div className="brand light">
          <span className="brand-icon">R</span>

          <span>
            Route<span className="accent">Mate</span>
            <small>BUS BOOKING PLATFORM</small>
          </span>
        </div>

        <div className="art-copy">
          <span className="eyebrow">TRAVEL SMARTER</span>
          <h1>Your journey<br />starts here.</h1>
          <p>
            One platform to connect routes, manage bookings
            and keep every journey moving.
          </p>
          <div className="route-line">
            ● ━━━━━━━━━━━━━━━━━━━━━━━ ●
          </div>
        </div>

        <div className="art-foot">
          SIMPLE · SMART · RELIABLE
        </div>
      </div>

      <div className="auth-form-wrap">
        <form className="auth-form" onSubmit={submit}>
          <span className="eyebrow">WELCOME TO ROUTEMATE</span>

          <h2>
            {mode === "login"
              ? "Sign in to your account"
              : "Create your account"}
          </h2>

          <p>
            {mode === "login"
              ? "Enter your details to continue."
              : "Register as a passenger."}
          </p>

          {mode === "register" && (
            <>
              <Field
                label="Full name"
                name="name"
                form={form}
                set={setForm}
                required
              />

              <Field
                label="Username"
                name="username"
                form={form}
                set={setForm}
                required
              />
            </>
          )}

          <Field
            label="Email address"
            name="email"
            form={form}
            set={setForm}
            type="email"
            required
          />

          <Field
            label="Password"
            name="password"
            form={form}
            set={setForm}
            type="password"
            required
          />

          {error && (
            <div className="alert error">
              {error}
            </div>
          )}

          <button className="primary full" disabled={busy}>
            {busy
              ? "Please wait..."
              : mode === "login"
              ? "Sign in"
              : "Create account"}
          </button>

          <div className="switch-auth">
            {mode === "login"
              ? "New to RouteMate?"
              : "Already have an account?"}

            <button
              type="button"
              onClick={() => {
                setMode(mode === "login" ? "register" : "login");
                setError("");
                setForm({});
              }}
            >
              {mode === "login"
                ? "Create account"
                : "Sign in"}
            </button>
          </div>

          <small className="auth-note">
            Staff and admin accounts should be created by an administrator.
          </small>
        </form>
      </div>
    </div>
  );
}

export default App;
