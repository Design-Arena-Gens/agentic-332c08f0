export type OperationType =
  | "insert"
  | "delete"
  | "search"
  | "rotation"
  | "traversal";

export interface AVLLogEntry {
  id: string;
  timestamp: number;
  type: OperationType;
  header: string;
  description: string;
}

export interface AVLNode {
  key: number;
  height: number;
  left: AVLNode | null;
  right: AVLNode | null;
}

const MIN_SCALE = 0.3;
const MAX_SCALE = 3;

export const ZOOM_LIMITS = { min: MIN_SCALE, max: MAX_SCALE };

const createLogId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;

const pushLog = (
  logs: AVLLogEntry[],
  type: OperationType,
  header: string,
  description: string,
) => {
  logs.push({
    id: createLogId(),
    timestamp: Date.now(),
    type,
    header,
    description,
  });
};

const height = (node: AVLNode | null) => (node ? node.height : 0);

const updateHeight = (node: AVLNode) =>
  Math.max(height(node.left), height(node.right)) + 1;

const getBalance = (node: AVLNode | null) =>
  node ? height(node.left) - height(node.right) : 0;

const cloneNode = (node: AVLNode): AVLNode => ({
  key: node.key,
  height: node.height,
  left: node.left,
  right: node.right,
});

const rotateRight = (
  y: AVLNode,
  logs: AVLLogEntry[],
  trigger: string,
): AVLNode => {
  const x = y.left!;
  const T2 = x.right;

  pushLog(
    logs,
    "rotation",
    `Right Rotation at ${y.key}`,
    `${trigger} imbalance resolved by right rotation because left subtree of ${y.key} is taller than right.`,
  );

  const newY = cloneNode(y);
  const newX = cloneNode(x);

  newX.right = newY;
  newY.left = T2 ? cloneNode(T2) : null;

  newY.height = updateHeight(newY);
  newX.height = updateHeight(newX);

  return newX;
};

const rotateLeft = (
  x: AVLNode,
  logs: AVLLogEntry[],
  trigger: string,
): AVLNode => {
  const y = x.right!;
  const T2 = y.left;

  pushLog(
    logs,
    "rotation",
    `Left Rotation at ${x.key}`,
    `${trigger} imbalance resolved by left rotation because right subtree of ${x.key} is taller than left.`,
  );

  const newX = cloneNode(x);
  const newY = cloneNode(y);

  newX.right = T2 ? cloneNode(T2) : null;
  newY.left = newX;

  newX.height = updateHeight(newX);
  newY.height = updateHeight(newY);

  return newY;
};

const rebalance = (
  node: AVLNode,
  logs: AVLLogEntry[],
  context: string,
): AVLNode => {
  node.height = updateHeight(node);
  const balance = getBalance(node);

  if (balance > 1) {
    const leftBalance = getBalance(node.left);
    if (leftBalance < 0) {
      pushLog(
        logs,
        "rotation",
        `Left-Right Rotation at ${node.key}`,
        `${context}: Left subtree of ${node.key} is heavy, but child ${node.left?.key} leans right. Performing left rotation on ${node.left?.key} before right rotation.`,
      );
      const newLeft = rotateLeft(node.left!, logs, context);
      node.left = newLeft;
    }
    return rotateRight(node, logs, context);
  }

  if (balance < -1) {
    const rightBalance = getBalance(node.right);
    if (rightBalance > 0) {
      pushLog(
        logs,
        "rotation",
        `Right-Left Rotation at ${node.key}`,
        `${context}: Right subtree of ${node.key} is heavy, but child ${node.right?.key} leans left. Performing right rotation on ${node.right?.key} before left rotation.`,
      );
      const newRight = rotateRight(node.right!, logs, context);
      node.right = newRight;
    }
    return rotateLeft(node, logs, context);
  }

  return node;
};

export interface OperationResult {
  root: AVLNode | null;
  logs: AVLLogEntry[];
  visited: number[];
}

export const insertValue = (
  root: AVLNode | null,
  key: number,
): OperationResult => {
  const logs: AVLLogEntry[] = [];
  const visited: number[] = [];
  pushLog(
    logs,
    "insert",
    `Insert ${key}`,
    `Starting insertion for ${key}.`,
  );

  const insertRec = (node: AVLNode | null, depth: number): AVLNode => {
    if (!node) {
      pushLog(
        logs,
        "insert",
        `Place ${key}`,
        `Reached depth ${depth}. Inserting ${key} as a new leaf node.`,
      );
      return {
        key,
        height: 1,
        left: null,
        right: null,
      };
    }

    visited.push(node.key);
    const cloned = cloneNode(node);

    if (key < node.key) {
      pushLog(
        logs,
        "insert",
        `Traverse Left`,
        `${key} < ${node.key}. Moving left from ${node.key} at depth ${depth}.`,
      );
      cloned.left = insertRec(node.left, depth + 1);
    } else if (key > node.key) {
      pushLog(
        logs,
        "insert",
        `Traverse Right`,
        `${key} > ${node.key}. Moving right from ${node.key} at depth ${depth}.`,
      );
      cloned.right = insertRec(node.right, depth + 1);
    } else {
      pushLog(
        logs,
        "insert",
        `Duplicate ${key}`,
        `Node ${key} already exists. Skipping insertion to maintain unique keys.`,
      );
      return cloned;
    }

    return rebalance(cloned, logs, `Insert ${key}`);
  };

  const newRoot = insertRec(root, 0);
  visited.push(key);
  return { root: newRoot, logs, visited };
};

const findMinNode = (node: AVLNode): AVLNode => {
  let current = node;
  while (current.left) {
    current = current.left;
  }
  return current;
};

export const deleteValue = (
  root: AVLNode | null,
  key: number,
): OperationResult => {
  const logs: AVLLogEntry[] = [];
  const visited: number[] = [];
  pushLog(
    logs,
    "delete",
    `Delete ${key}`,
    `Initiating deletion for ${key}.`,
  );

  const deleteRec = (node: AVLNode | null, depth: number): AVLNode | null => {
    if (!node) {
      pushLog(
        logs,
        "delete",
        `Missing ${key}`,
        `Reached empty branch at depth ${depth}. ${key} does not exist in the tree.`,
      );
      return null;
    }

    visited.push(node.key);
    const cloned = cloneNode(node);

    if (key < node.key) {
      pushLog(
        logs,
        "delete",
        `Traverse Left`,
        `${key} < ${node.key}. Exploring left subtree at depth ${depth}.`,
      );
      cloned.left = deleteRec(node.left, depth + 1);
    } else if (key > node.key) {
      pushLog(
        logs,
        "delete",
        `Traverse Right`,
        `${key} > ${node.key}. Exploring right subtree at depth ${depth}.`,
      );
      cloned.right = deleteRec(node.right, depth + 1);
    } else {
      if (!node.left && !node.right) {
        pushLog(
          logs,
          "delete",
          `Leaf Deletion`,
          `${key} is a leaf. Removing node directly.`,
        );
        return null;
      }

      if (!node.left || !node.right) {
        const child = node.left ? "left" : "right";
        pushLog(
          logs,
          "delete",
          `Single Child`,
          `${key} has a single ${child} child. Replacing ${key} with child node ${node[child]?.key}.`,
        );
        return node.left ? cloneNode(node.left) : cloneNode(node.right!);
      }

      const successor = findMinNode(node.right);
      pushLog(
        logs,
        "delete",
        `Two Children`,
        `${key} has two children. Using inorder successor ${successor.key} for replacement.`,
      );
      cloned.key = successor.key;
      cloned.right = deleteRec(node.right, depth + 1);
    }

    return rebalance(cloned, logs, `Delete ${key}`);
  };

  const newRoot = deleteRec(root, 0);
  return { root: newRoot, logs, visited };
};

export const searchValue = (
  root: AVLNode | null,
  key: number,
): { found: boolean; logs: AVLLogEntry[]; visited: number[] } => {
  const logs: AVLLogEntry[] = [];
  const visited: number[] = [];
  pushLog(
    logs,
    "search",
    `Search ${key}`,
    `Starting search for ${key}.`,
  );

  let current = root;
  let depth = 0;

  while (current) {
    visited.push(current.key);
    if (key === current.key) {
      pushLog(
        logs,
        "search",
        `Found ${key}`,
        `Located ${key} at depth ${depth}. Search complete in O(log n) time.`,
      );
      return { found: true, logs, visited: [...visited] };
    }
    if (key < current.key) {
      pushLog(
        logs,
        "search",
        `Go Left`,
        `${key} < ${current.key}. Moving left from ${current.key} (depth ${depth}).`,
      );
      current = current.left;
    } else {
      pushLog(
        logs,
        "search",
        `Go Right`,
        `${key} > ${current.key}. Moving right from ${current.key} (depth ${depth}).`,
      );
      current = current.right;
    }
    depth += 1;
  }

  pushLog(
    logs,
    "search",
    `Not Found`,
    `${key} was not found. Search exhausted in O(log n) time.`,
  );
  return { found: false, logs, visited };
};

export type TraversalType = "inorder" | "preorder" | "postorder" | "level";

export const traverseTree = (
  root: AVLNode | null,
  type: TraversalType,
): { sequence: number[]; logs: AVLLogEntry[] } => {
  const logs: AVLLogEntry[] = [];
  const order: number[] = [];

  pushLog(
    logs,
    "traversal",
    `Traversal: ${type}`,
    `Starting ${type} traversal.`,
  );

  if (type === "inorder") {
    const dfs = (node: AVLNode | null) => {
      if (!node) return;
      dfs(node.left);
      order.push(node.key);
      dfs(node.right);
    };
    dfs(root);
    pushLog(
      logs,
      "traversal",
      `Traversal Complete`,
      `Inorder traversal visited nodes in ascending order: ${order.join(", ") || "∅"}.`,
    );
  } else if (type === "preorder") {
    const dfs = (node: AVLNode | null) => {
      if (!node) return;
      order.push(node.key);
      dfs(node.left);
      dfs(node.right);
    };
    dfs(root);
    pushLog(
      logs,
      "traversal",
      `Traversal Complete`,
      `Preorder traversal recorded visit sequence: ${order.join(", ") || "∅"}.`,
    );
  } else if (type === "postorder") {
    const dfs = (node: AVLNode | null) => {
      if (!node) return;
      dfs(node.left);
      dfs(node.right);
      order.push(node.key);
    };
    dfs(root);
    pushLog(
      logs,
      "traversal",
      `Traversal Complete`,
      `Postorder traversal captured exit sequence: ${order.join(", ") || "∅"}.`,
    );
  } else {
    const queue: AVLNode[] = [];
    if (root) queue.push(root);
    while (queue.length) {
      const current = queue.shift()!;
      order.push(current.key);
      if (current.left) queue.push(current.left);
      if (current.right) queue.push(current.right);
    }
    pushLog(
      logs,
      "traversal",
      `Traversal Complete`,
      `Level-order traversal explored breadth-first: ${order.join(", ") || "∅"}.`,
    );
  }

  return { sequence: order, logs };
};
