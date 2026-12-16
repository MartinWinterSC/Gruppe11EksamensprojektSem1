// 1. CONFIGURATION & DATA
const storageKey = "myBudget";
const storageVersion = 1;
const categoryTypes = ["income", "expenses"];

const chartColors = {
    income: ["#278B68", "#429E80", "#64B49A", "#82C7AE"],
    expenses: ["#447BC1", "#D69A48", "#8D72B5", "#559BA5", "#8A9870"],
    positive: "#278B68",
    negative: "#C16B75"
};

let budget = {
    income: [],
    expenses: []
};

// Tracks active number animations to prevent overlapping animations.
const activeAnimations = new WeakMap();

// Generates unique IDs for custom categories.
function createId() {
    if (
        typeof crypto !== "undefined" &&
        typeof crypto.randomUUID === "function"
    ) {
        return crypto.randomUUID();
    }

    return `category-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function isValidCategoryType(type) {
    return categoryTypes.includes(type);
}

// 2. LOCAL STORAGE
function saveBudget() {
    try {
        localStorage.setItem(
            storageKey,
            JSON.stringify({
                version: storageVersion,
                budget
            })
        );
    } catch (error) {
        console.error("Could not save budget:", error);
    }
}

// Reads the default categories from the HTML.
function readDefaultCategories(type) {
    const container = document.getElementById(`${type}-categories`);

    if (!container) return [];

    return Array.from(container.querySelectorAll(".category"))
        .map(element => {
            const id = element.dataset.id;
            const nameInput = element.querySelector(".categoryName");
            const amountInput = element.querySelector(".categoryAmount");

            if (!id || !nameInput || !amountInput) return null;

            return {
                id,
                name: nameInput.value.trim(),
                amount: 0,
                custom: false
            };
        })
        .filter(Boolean);
}

// Normalizes saved category data.
function normalizeCategory(category, fallbackName) {
    const amount = Number(category.amount);
    const name = typeof category.name === "string"
        ? category.name.trim().slice(0, 40)
        : "";

    return {
        id: typeof category.id === "string" && category.id.length
            ? category.id
            : createId(),

        name: name || fallbackName,

        amount: Number.isFinite(amount) && amount >= 0
            ? amount
            : 0,

        custom: Boolean(category.custom)
    };
}

// Merges saved categories with the default HTML categories.
function mergeCategories(defaults, savedCategories) {
    const savedById = new Map(
        savedCategories
            .filter(category => category && typeof category.id === "string")
            .map(category => [category.id, category])
    );

    const merged = defaults.map(defaultCategory => {
        const saved = savedById.get(defaultCategory.id);

        if (!saved) return { ...defaultCategory };

        return {
            ...defaultCategory,
            ...normalizeCategory(saved, defaultCategory.name),
            id: defaultCategory.id,
            custom: false
        };
    });

    const usedIds = new Set(merged.map(category => category.id));

    savedCategories.forEach(category => {
        if (!category || category.custom !== true) return;

        const normalized = normalizeCategory(category, "Custom category");

        if (usedIds.has(normalized.id)) return;

        merged.push(normalized);
        usedIds.add(normalized.id);
    });

    return merged;
}

// Loads saved data and merges it with the HTML categories.
function loadBudget() {
    const defaultBudget = {
        income: readDefaultCategories("income"),
        expenses: readDefaultCategories("expenses")
    };

    let savedData;

    try {
        savedData = localStorage.getItem(storageKey);
    } catch (error) {
        console.error("Could not access localStorage:", error);
        budget = defaultBudget;
        return;
    }

    if (!savedData) {
        budget = defaultBudget;
        return;
    }

    try {
        const parsedData = JSON.parse(savedData);

        const savedBudget = parsedData?.version === storageVersion
            ? parsedData.budget
            : parsedData;

        if (
            !savedBudget ||
            !Array.isArray(savedBudget.income) ||
            !Array.isArray(savedBudget.expenses)
        ) {
            throw new Error("Invalid budget structure.");
        }

        budget = {
            income: mergeCategories(defaultBudget.income, savedBudget.income),
            expenses: mergeCategories(defaultBudget.expenses, savedBudget.expenses)
        };
    } catch (error) {
        console.error("Could not load budget:", error);
        budget = defaultBudget;
    }
}

// 3. BUDGET CALCULATIONS
function sumAmounts(categories) {
    return categories.reduce(
        (sum, category) => sum + category.amount,
        0
    );
}

function calculateBudget() {
    const totalIncome = sumAmounts(budget.income);
    const totalExpenses = sumAmounts(budget.expenses);

    return {
        totalIncome,
        totalExpenses,
        remaining: totalIncome - totalExpenses
    };
}

function formatCurrency(amount) {
    return new Intl.NumberFormat("da-DK", {
        style: "currency",
        currency: "DKK",
        maximumFractionDigits: 2
    }).format(amount);
}

// 4. BUDGET MANAGEMENT
function updateBudget({ refreshCategories = true } = {}) {
    saveBudget();

    if (refreshCategories) {
        categoryTypes.forEach(renderCategories);
    }

    renderVisualization();
}

function addCategory(type, name) {
    if (!isValidCategoryType(type)) return;

    const cleanName = name.trim().slice(0, 40);
    if (!cleanName) return;

    budget[type].push({
        id: createId(),
        name: cleanName,
        amount: 0,
        custom: true
    });

    updateBudget();
}

function deleteCategory(type, id) {
    if (!isValidCategoryType(type)) return;

    const category = budget[type].find(item => item.id === id);

    if (!category || !category.custom) return;

    budget[type] = budget[type].filter(item => item.id !== id);
    updateBudget();
}

function updateCategoryName(type, id, newName) {
    if (!isValidCategoryType(type)) return;

    const category = budget[type].find(item => item.id === id);
    if (!category) return;

    const cleanName = newName.trim().slice(0, 40);
    if (!cleanName) return;

    category.name = cleanName;

    updateBudget({ refreshCategories: false });
}

function updateCategoryAmount(type, id, value) {
    if (!isValidCategoryType(type)) return;

    const category = budget[type].find(item => item.id === id);
    if (!category) return;

    const amount = Number(value);

    category.amount = Number.isFinite(amount) && amount >= 0
        ? amount
        : 0;

    updateBudget({ refreshCategories: false });
}

// 5. DEFAULT CATEGORY RENDERING
function renderDefaultCategories(type) {
    const container = document.getElementById(`${type}-categories`);
    if (!container) return;

    budget[type]
        .filter(category => !category.custom)
        .forEach(category => {
            const element = container.querySelector(
                `.category[data-id="${CSS.escape(category.id)}"]`
            );

            if (!element) return;

            const nameInput = element.querySelector(".categoryName");
            const amountInput = element.querySelector(".categoryAmount");

            if (nameInput) nameInput.value = category.name;
            if (amountInput) amountInput.value = category.amount;
        });
}

// Attaches event listeners to the hardcoded HTML categories.
function setupDefaultCategoryListeners(type) {
    const container = document.getElementById(`${type}-categories`);
    if (!container) return;

    container.querySelectorAll(".category").forEach(element => {
        const id = element.dataset.id;
        const nameInput = element.querySelector(".categoryName");
        const amountInput = element.querySelector(".categoryAmount");

        if (!id || !nameInput || !amountInput) return;

        nameInput.addEventListener("change", () => {
            const category = budget[type].find(item => item.id === id);
            if (!category) return;

            const newName = nameInput.value.trim();

            if (!newName) {
                nameInput.value = category.name;
                return;
            }

            updateCategoryName(type, id, newName);
        });

        amountInput.addEventListener("input", () => {
            updateCategoryAmount(type, id, amountInput.value);
        });
    });
}

// 6. CUSTOM CATEGORY RENDERING
function renderCategories(type) {
    const container = document.getElementById(`${type}-custom-categories`);
    if (!container) return;

    container.replaceChildren();

    budget[type]
        .filter(category => category.custom)
        .forEach(category => {
            const categoryElement = document.createElement("div");
            categoryElement.className = "category";
            categoryElement.dataset.id = category.id;

            // CATEGORY NAME
            const nameInput = document.createElement("input");
            nameInput.type = "text";
            nameInput.className = "categoryName";
            nameInput.value = category.name;
            nameInput.maxLength = 40;
            nameInput.setAttribute("aria-label", `${type} category name`);

            nameInput.addEventListener("change", () => {
                const newName = nameInput.value.trim();

                if (!newName) {
                    nameInput.value = category.name;
                    return;
                }

                updateCategoryName(type, category.id, newName);
            });

            // CATEGORY AMOUNT
            const amountInput = document.createElement("input");
            amountInput.type = "number";
            amountInput.className = "categoryAmount";
            amountInput.min = "0";
            amountInput.step = "0.01";
            amountInput.value = category.amount;
            amountInput.placeholder = "Monthly amount";
            amountInput.setAttribute(
                "aria-label",
                `Monthly amount for ${category.name}`
            );

            amountInput.addEventListener("input", () => {
                updateCategoryAmount(type, category.id, amountInput.value);
            });

            // DELETE BUTTON
            const deleteButton = document.createElement("button");
            deleteButton.type = "button";
            deleteButton.className = "deleteCategory";
            deleteButton.textContent = "Delete";

            deleteButton.addEventListener("click", () => {
                deleteCategory(type, category.id);
            });

            categoryElement.append(nameInput, amountInput, deleteButton);
            container.append(categoryElement);
        });
}

// 7. ADD CATEGORY FORMS
function setupAddCategoryForm(type, formId, inputId) {
    const form = document.getElementById(formId);
    const input = document.getElementById(inputId);

    if (!form || !input) return;

    form.addEventListener("submit", event => {
        event.preventDefault();

        addCategory(type, input.value);

        input.value = "";
        input.focus();
    });
}

// 8. VISUALIZATION
function getCategoryColor(type, index) {
    const palette = chartColors[type];

    if (!Array.isArray(palette) || palette.length === 0) {
        return chartColors.positive;
    }

    return palette[index % palette.length];
}

function getOrCreateBudgetSegment(container, segmentId, isRemaining = false) {
    let segment = Array.from(container.children).find(
        element => element.dataset.segmentId === String(segmentId)
    );

    const isNew = !segment;

    if (!segment) {
        segment = document.createElement("div");
        segment.className = "budgetSegment";
        segment.dataset.segmentId = String(segmentId);
        segment.style.width = "0%";

        const label = document.createElement("span");
        label.className = "budgetSegmentLabel";

        segment.appendChild(label);
        container.appendChild(segment);
    }

    segment.classList.toggle("budgetSegmentRemaining", isRemaining);

    return { segment, isNew };
}

function updateBudgetSegment(
    segment,
    isNew,
    width,
    color,
    details,
    labelText
) {
    segment.style.backgroundColor = color;
    segment.title = details;
    segment.setAttribute("role", "img");
    segment.setAttribute("aria-label", details);

    const label = segment.querySelector(".budgetSegmentLabel");
    if (label) label.textContent = labelText;

    segment.dataset.targetWidth = width;

    if (isNew) {
        requestAnimationFrame(() => {
            if (segment.isConnected) {
                segment.style.width = segment.dataset.targetWidth;
            }
        });
    } else {
        segment.style.width = width;
    }
}

function renderBar(
    containerId,
    categories,
    scale,
    type,
    totalIncome,
    totalExpenses
) {
    const container = document.getElementById(containerId);
    if (!container) return;

    const desiredSegments = [];

    categories.forEach((category, index) => {
        const amount = Math.max(0, Number(category.amount) || 0);
        if (amount <= 0) return;

        const widthValue = (amount / scale) * 100;
        const width = `${widthValue}%`;
        const color = getCategoryColor(type, index);
        const details = `${category.name}: ${formatCurrency(amount)}`;

        const { segment, isNew } = getOrCreateBudgetSegment(
            container,
            category.id
        );

        updateBudgetSegment(
            segment,
            isNew,
            width,
            color,
            details,
            widthValue >= 12 ? category.name : ""
        );

        desiredSegments.push(segment);
    });

    // INCOME: Show a negative segment when expenses exceed income.
    if (type === "income") {
        const deficitAmount = Math.max(0, totalExpenses - totalIncome);
        const width = `${(deficitAmount / scale) * 100}%`;
        const details = `Budget deficit: ${formatCurrency(deficitAmount)}`;

        const { segment, isNew } = getOrCreateBudgetSegment(
            container,
            "negative",
            true
        );

        updateBudgetSegment(
            segment,
            isNew,
            width,
            chartColors.negative,
            details,
            ""
        );

        desiredSegments.push(segment);
    }

    // EXPENSES: Always show the remaining-money segment.
    if (type === "expenses") {
        const remainingAmount = Math.max(0, totalIncome - totalExpenses);
        const width = `${(remainingAmount / scale) * 100}%`;
        const details = `Remaining: ${formatCurrency(remainingAmount)}`;

        const { segment, isNew } = getOrCreateBudgetSegment(
            container,
            "remaining",
            true
        );

        updateBudgetSegment(
            segment,
            isNew,
            width,
            chartColors.positive,
            details,
            ""
        );

        desiredSegments.push(segment);
    }

    // Keep segments in the same order as their categories.
    desiredSegments.forEach((segment, index) => {
        const currentElement = container.children[index];

        if (currentElement !== segment) {
            container.insertBefore(segment, currentElement || null);
        }
    });

    // Remove segments that are no longer needed.
    const desiredSet = new Set(desiredSegments);

    Array.from(container.children).forEach(segment => {
        if (!desiredSet.has(segment)) {
            segment.remove();
        }
    });
}

// Updates the budget summary background based on remaining money.
function updateBudgetSummaryColor(remaining) {
    const summary = document.querySelector(".budgetSummary");
    if (!summary) return;

    summary.style.backgroundColor = remaining < 0
        ? chartColors.negative
        : chartColors.positive;
}

// Cancels an existing animation for an element.
function cancelNumberAnimation(element) {
    const animation = activeAnimations.get(element);
    if (!animation) return;

    cancelAnimationFrame(animation.frameId);
    activeAnimations.delete(element);
}

function animateNumber(
    element,
    start,
    end,
    duration = 500,
    formatter = value => value
) {
    if (!element) return;

    // Continue from the current animation value if one is active.
    const previousAnimation = activeAnimations.get(element);

    if (previousAnimation) {
        cancelAnimationFrame(previousAnimation.frameId);
        start = previousAnimation.currentValue;
    }

    const startTime = performance.now();

    const animation = {
        frameId: 0,
        currentValue: start
    };

    activeAnimations.set(element, animation);

    function update(currentTime) {
        const elapsed = currentTime - startTime;
        const progress = Math.min(elapsed / duration, 1);

        // Smooth ease-in-out animation.
        const easedProgress = progress < 0.5
            ? 2 * progress * progress
            : 1 - Math.pow(-2 * progress + 2, 2) / 2;

        const currentValue = start + (end - start) * easedProgress;

        animation.currentValue = currentValue;
        element.textContent = formatter(currentValue);

        if (progress < 1) {
            animation.frameId = requestAnimationFrame(update);
        } else {
            activeAnimations.delete(element);
        }
    }

    animation.frameId = requestAnimationFrame(update);
}

// Updates an animated display and remembers its target value.
function updateAnimatedDisplay(element, value, formatter) {
    if (!element) return;

    const previousValue = Number(element.dataset.currentValue ?? value);

    animateNumber(element, previousValue, value, 500, formatter);
    element.dataset.currentValue = value;
}

function setTextContent(elementId, value) {
    const element = document.getElementById(elementId);
    if (element) element.textContent = value;
}

function renderVisualization() {
    const {
        totalIncome,
        totalExpenses,
        remaining
    } = calculateBudget();

    const scale = Math.max(totalIncome, totalExpenses, 1);

    renderBar(
        "income-bar",
        budget.income,
        scale,
        "income",
        totalIncome,
        totalExpenses
    );

    renderBar(
        "expenses-bar",
        budget.expenses,
        scale,
        "expenses",
        totalIncome,
        totalExpenses
    );

    updateBudgetSummaryColor(remaining);

    // TOTAL INCOME & EXPENSES
    setTextContent("total-income", formatCurrency(totalIncome));
    setTextContent("total-expenses", formatCurrency(totalExpenses));

    // REMAINING MONEY
    const remainingDisplay = document.getElementById("remaining-amount");

    updateAnimatedDisplay(remainingDisplay, remaining, formatCurrency);

    // REMAINING PERCENTAGE
    const percentageDisplay = document.getElementById("remaining-percent");

    if (percentageDisplay) {
        if (totalIncome > 0) {
            const percentage = (remaining / totalIncome) * 100;

            updateAnimatedDisplay(
                percentageDisplay,
                percentage,
                value => `${value.toFixed(1)}%`
            );
        } else {
            cancelNumberAnimation(percentageDisplay);
            percentageDisplay.textContent = "—";
            delete percentageDisplay.dataset.currentValue;
        }
    }

    // STATUS MESSAGE
    let statusMessage;

    if (totalIncome === 0 && totalExpenses === 0) {
        statusMessage = "Add your monthly income and expenses to see your budget.";
    } else if (totalIncome === 0) {
        statusMessage = "Add an income source to compare your expenses.";
    } else if (remaining > 0) {
        statusMessage = `You have ${formatCurrency(remaining)} left this month.`;
    } else if (remaining < 0) {
        statusMessage = `Your expenses exceed your income by ${formatCurrency(Math.abs(remaining))}.`;
    } else {
        statusMessage = "Your income and expenses are equal.";
    }

    setTextContent("budget-status", statusMessage);
}

// 9. INITIALIZATION
function initBudgetApp() {
    loadBudget();

    categoryTypes.forEach(renderDefaultCategories);
    categoryTypes.forEach(setupDefaultCategoryListeners);
    categoryTypes.forEach(renderCategories);

    setupAddCategoryForm("income", "add-income-form", "new-income-name");
    setupAddCategoryForm("expenses", "add-expenses-form", "new-expenses-name");

    renderVisualization();
    saveBudget();
}

// Run once the HTML has loaded.
if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initBudgetApp, { once: true });
} else {
    initBudgetApp();
}