import { useState, useEffect } from "react";
import axios from "axios";
import "./App.css";

const API = "http://localhost:3000/api/todos";

function App() {
  const [todos, setTodos] = useState([]);
  const [text, setText] = useState("");
  const [filter, setFilter] = useState("all");

  useEffect(() => {
    axios.get(API).then((res) => setTodos(res.data));
  }, []);

  const addTodo = async () => {
    if (!text.trim()) return;
    const res = await axios.post(API, { text: text.trim() });
    setTodos([...todos, res.data]);
    setText("");
  };

  const toggleTodo = async (todo) => {
    const res = await axios.put(`${API}/${todo.id}`, {
      completed: !todo.completed,
    });
    setTodos(todos.map((t) => (t.id === todo.id ? res.data : t)));
  };

  const deleteTodo = async (id) => {
    await axios.delete(`${API}/${id}`);
    setTodos(todos.filter((t) => t.id !== id));
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter") addTodo();
  };

  const filtered = todos.filter((t) => {
    if (filter === "active") return !t.completed;
    if (filter === "completed") return t.completed;
    return true;
  });

  const remaining = todos.filter((t) => !t.completed).length;

  return (
    <div className="app">
      <div className="card">
        <header className="header">
          <h1>My Tasks</h1>
          <p className="subtitle">
            {todos.length === 0
              ? "No tasks yet — add one below"
              : `${remaining} of ${todos.length} remaining`}
          </p>
        </header>

        <div className="input-row">
          <input
            type="text"
            placeholder="What needs to be done?"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={handleKeyDown}
            autoFocus
          />
          <button className="add-btn" onClick={addTodo} disabled={!text.trim()}>
            Add
          </button>
        </div>

        <div className="filters">
          {["all", "active", "completed"].map((f) => (
            <button
              key={f}
              className={`filter-btn ${filter === f ? "active" : ""}`}
              onClick={() => setFilter(f)}
            >
              {f.charAt(0).toUpperCase() + f.slice(1)}
            </button>
          ))}
        </div>

        <ul className="todo-list">
          {filtered.length === 0 ? (
            <li className="empty">
              {filter === "all" ? "Your list is empty" : `No ${filter} tasks`}
            </li>
          ) : (
            filtered.map((todo) => (
              <li
                key={todo.id}
                className={`todo-item ${todo.completed ? "done" : ""}`}
              >
                <button
                  className="checkbox"
                  onClick={() => toggleTodo(todo)}
                  aria-label="Toggle todo"
                >
                  {todo.completed && "✓"}
                </button>
                <span className="todo-text" onClick={() => toggleTodo(todo)}>
                  {todo.text}
                </span>
                <button
                  className="delete-btn"
                  onClick={() => deleteTodo(todo.id)}
                  aria-label="Delete todo"
                >
                  ✕
                </button>
              </li>
            ))
          )}
        </ul>

        {todos.some((t) => t.completed) && (
          <footer className="footer">
            <button
              className="clear-btn"
              onClick={async () => {
                const completed = todos.filter((t) => t.completed);
                await Promise.all(
                  completed.map((t) => axios.delete(`${API}/${t.id}`)),
                );
                setTodos(todos.filter((t) => !t.completed));
              }}
            >
              Clear completed
            </button>
          </footer>
        )}
      </div>
      <p className="credit">Todo App · React + Express</p>
    </div>
  );
}

export default App;
