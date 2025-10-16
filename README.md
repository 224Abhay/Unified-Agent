# 🌟 Agentic AI: Unified Agent Platform

## 🚀 Overview
Agentic AI is a cutting-edge platform designed to unify AI tools and capabilities under a single, adaptive agent. Whether you need real-time web searches, document analysis, or appointment bookings, Agentic AI has you covered with its modular and extensible architecture.

---

## ✨ Features
- **🤖 UnifiedAgent**: A central AI agent that intelligently selects and uses tools to answer queries.
- **🔌 Tool Plugins**: Modular tools for web search, document analysis (RAG), booking, and more.
- **💬 Conversational UI**: A sleek and modern chat interface for seamless user interaction.
- **🧠 Hybrid Planning**: Combines rule-based logic with LLM-based planning for robust decision-making.
- **🔧 Extensible Architecture**: Easily add new tools or capabilities to meet your needs.
- **📊 MySQL Integration**: Store bookings and appointments in a local MySQL database.
- **🎨 Modern Frontend**: Built with React, Tailwind CSS, and Vite for a fast and beautiful UI.

---

## 🛠️ Getting Started

### Prerequisites
- **Node.js** (v18+ recommended)
- **npm**
- **MySQL** (for booking tool)

### Installation
1. **Clone the repository:**
   ```bash
   git clone <your-repo-url>
   cd Agentic\ AI/Agent
   ```
2. **Install dependencies:**
   ```bash
   npm install
   ```
3. **Configure MySQL:**
   - Ensure you have a local MySQL server running.
   - Create a database named `appointments` and a `bookings` table with the required schema.
   - Update MySQL credentials in `src/agents/tools/booking-tool.ts` if needed.
4. **Start the development server:**
   ```bash
   npm run dev
   ```

---

## 📂 Project Structure
```
Agentic AI/Agent/
├── public/                # Static assets
├── src/
│   ├── agents/            # Agent logic and tool plugins
│   ├── components/        # React UI components
│   ├── hooks/             # Custom React hooks
│   ├── lib/               # Utility libraries
│   ├── pages/             # App pages
│   └── ...
├── package.json           # Project metadata and scripts
├── tailwind.config.ts     # Tailwind CSS configuration
├── vite.config.ts         # Vite build configuration
└── README.md              # Project documentation
```

---

## 🔧 Tooling & Extensibility
- **Adding Tools**: Implement a new tool in `src/agents/tools/` and register it in the agent.
- **Customizing Prompts**: Prompts for planning and synthesis are in `src/agents/base-agent.ts`.
- **Frontend**: UI components are in `src/components/` and can be customized or extended.

---

## 🧪 Samples
Explore the `Samples/` directory for example use cases and demonstrations of Agentic AI in action. These samples showcase how to:
- Use the UnifiedAgent for various queries.
- Integrate new tools into the platform.
- Test the system with real-world scenarios.

### Sample Images
Below are some visual examples of Agentic AI in action:

#### UnifiedAgent in Action
![UnifiedAgent Example](Samples/tools.png)

#### Booking Tool Demonstration
![Booking Tool Example](Samples/booking.png)

#### Web Search Tool in Use
![Web Search Tool Example](Samples/web_search_1_1.png)

To get started with the samples, navigate to the `Samples/` folder and follow the instructions provided in each example.

---

## ⚠️ Disclaimer
This project is for **research and educational purposes only**. It is not intended for production use. The authors and contributors are not responsible for any misuse, data loss, or damages resulting from the use of this software. Use at your own risk.

---

## 📜 License
This project is licensed under the [MIT License](LICENSE).

---

## 🙌 Acknowledgements
- **OpenAI, Tavily, and other API providers**
- **React, Tailwind CSS, Vite, and the open-source community**

---

For questions or contributions, please open an issue or submit a pull request. 🌟
