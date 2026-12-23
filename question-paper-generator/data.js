/* Seed Question Bank for PaperCraft AI (CS301: Data Structures & Algorithms) */

const UNIT_NAMES = {
  1: "Arrays, Linked Lists & Complexity",
  2: "Stacks & Queues",
  3: "Trees & Binary Search Trees",
  4: "Graphs & Shortest Paths",
  5: "Sorting, Searching & Hashing",
};

const SEED_QUESTIONS = [
  // Unit 1: Arrays, Linked Lists & Complexity
  { id: "q101", unit: 1, marks: 2, difficulty: "Easy", co: "CO1", topic: "Complexity", text: "Define Big-O notation and state the time complexity of linear search.", used: false, usedIn: null },
  { id: "q102", unit: 1, marks: 2, difficulty: "Easy", co: "CO1", topic: "Arrays", text: "State two key differences between an array and a singly linked list.", used: false, usedIn: null },
  { id: "q103", unit: 1, marks: 2, difficulty: "Medium", co: "CO1", topic: "Linked Lists", text: "What is a sentinel (dummy) head node in a linked list and why is it used?", used: true, usedIn: "Mid-Term 2025" },
  { id: "q104", unit: 1, marks: 5, difficulty: "Easy", co: "CO1", topic: "Linked Lists", text: "Write an algorithm to insert a new node at the beginning and end of a singly linked list.", used: false, usedIn: null },
  { id: "q105", unit: 1, marks: 5, difficulty: "Medium", co: "CO1", topic: "Complexity", text: "Compare Big-O, Big-Omega, and Big-Theta asymptotic notations with suitable examples.", used: false, usedIn: null },
  { id: "q106", unit: 1, marks: 5, difficulty: "Hard", co: "CO1", topic: "Linked Lists", text: "Explain Floyd's cycle detection algorithm to find a loop in a linked list and analyze its space complexity.", used: false, usedIn: null },
  { id: "q107", unit: 1, marks: 10, difficulty: "Medium", co: "CO1", topic: "Doubly Linked Lists", text: "Design a doubly linked list supporting insertion, deletion by value, and reverse traversal. Analyze the time complexity of each operation.", used: false, usedIn: null },
  { id: "q108", unit: 1, marks: 10, difficulty: "Hard", co: "CO1", topic: "Polynomial ADT", text: "Demonstrate how linked lists represent sparse polynomials and write an algorithm to add two polynomials in O(m + n) time.", used: false, usedIn: null },

  // Unit 2: Stacks & Queues
  { id: "q201", unit: 2, marks: 2, difficulty: "Easy", co: "CO2", topic: "Stacks", text: "List any four real-world applications of the stack data structure.", used: false, usedIn: null },
  { id: "q202", unit: 2, marks: 2, difficulty: "Easy", co: "CO2", topic: "Queues", text: "Differentiate between a linear queue and a circular queue in terms of memory utilization.", used: false, usedIn: null },
  { id: "q203", unit: 2, marks: 2, difficulty: "Medium", co: "CO2", topic: "Deque", text: "What is a double-ended queue (deque)? Give one practical use case.", used: false, usedIn: null },
  { id: "q204", unit: 2, marks: 5, difficulty: "Medium", co: "CO2", topic: "Expressions", text: "Convert the infix expression A + B * (C - D) / E into postfix notation showing the stack state at each step.", used: false, usedIn: null },
  { id: "q205", unit: 2, marks: 5, difficulty: "Easy", co: "CO2", topic: "Circular Queue", text: "Write the enqueue and dequeue algorithms for a circular queue implemented using an array.", used: false, usedIn: null },
  { id: "q206", unit: 2, marks: 5, difficulty: "Hard", co: "CO2", topic: "Stacks", text: "Explain how to evaluate whether a given string of parentheses, brackets, and braces is balanced using a stack.", used: true, usedIn: "End-Sem 2025" },
  { id: "q207", unit: 2, marks: 10, difficulty: "Medium", co: "CO2", topic: "Queue using Stacks", text: "Implement a FIFO queue using two stacks. Analyze both worst-case and amortized time complexities for enqueue and dequeue.", used: false, usedIn: null },
  { id: "q208", unit: 2, marks: 10, difficulty: "Hard", co: "CO2", topic: "Priority Queue", text: "Compare array-based, sorted-list, and heap-based implementations of a priority queue with a complete complexity table and scheduling use case.", used: false, usedIn: null },

  // Unit 3: Trees & Binary Search Trees
  { id: "q301", unit: 3, marks: 2, difficulty: "Easy", co: "CO3", topic: "Binary Trees", text: "Define a complete binary tree and distinguish it from a full binary tree.", used: false, usedIn: null },
  { id: "q302", unit: 3, marks: 2, difficulty: "Easy", co: "CO3", topic: "BST", text: "What is the key ordering property of a Binary Search Tree (BST)?", used: false, usedIn: null },
  { id: "q303", unit: 3, marks: 2, difficulty: "Medium", co: "CO3", topic: "AVL Trees", text: "Define balance factor in an AVL tree and list the four rotation types.", used: false, usedIn: null },
  { id: "q304", unit: 3, marks: 5, difficulty: "Easy", co: "CO3", topic: "Tree Traversals", text: "Explain inorder, preorder, and postorder traversals on a binary tree with a small illustrative example.", used: false, usedIn: null },
  { id: "q305", unit: 3, marks: 5, difficulty: "Medium", co: "CO3", topic: "BST Deletion", text: "Describe the three cases involved when deleting a node from a Binary Search Tree.", used: false, usedIn: null },
  { id: "q306", unit: 3, marks: 5, difficulty: "Hard", co: "CO3", topic: "Tree Construction", text: "Construct a unique binary tree from the given inorder and preorder traversal sequences and explain each step.", used: false, usedIn: null },
  { id: "q307", unit: 3, marks: 10, difficulty: "Hard", co: "CO3", topic: "AVL Trees", text: "Insert the keys 40, 20, 10, 25, 30, 22, 50 into an initially empty AVL tree, showing all balance factors and rotations performed.", used: false, usedIn: null },
  { id: "q308", unit: 3, marks: 10, difficulty: "Medium", co: "CO3", topic: "Binary Heaps", text: "Explain the max-heap data structure, its array representation, and trace the heapify-up and heapify-down operations.", used: true, usedIn: "End-Sem 2025" },

  // Unit 4: Graphs & Shortest Paths
  { id: "q401", unit: 4, marks: 2, difficulty: "Easy", co: "CO4", topic: "Graph Basics", text: "Compare adjacency matrix and adjacency list representations for a sparse graph.", used: false, usedIn: null },
  { id: "q402", unit: 4, marks: 2, difficulty: "Easy", co: "CO4", topic: "MST", text: "What is a Minimum Spanning Tree (MST) of a connected weighted graph?", used: false, usedIn: null },
  { id: "q403", unit: 4, marks: 2, difficulty: "Medium", co: "CO4", topic: "DAG", text: "State the prerequisite condition on a graph for topological sorting to exist.", used: false, usedIn: null },
  { id: "q404", unit: 4, marks: 5, difficulty: "Easy", co: "CO4", topic: "BFS & DFS", text: "Differentiate between Breadth-First Search (BFS) and Depth-First Search (DFS) in terms of data structures used and applications.", used: false, usedIn: null },
  { id: "q405", unit: 4, marks: 5, difficulty: "Medium", co: "CO4", topic: "Dijkstra", text: "Explain Dijkstra's shortest path algorithm and state why it fails with negative edge weights.", used: false, usedIn: null },
  { id: "q406", unit: 4, marks: 5, difficulty: "Hard", co: "CO4", topic: "Topological Sort", text: "Write Kahn's algorithm for topological sorting of a directed acyclic graph and explain how it detects cycles.", used: false, usedIn: null },
  { id: "q407", unit: 4, marks: 10, difficulty: "Medium", co: "CO4", topic: "Kruskal & Prim", text: "Compare Kruskal's and Prim's algorithms for finding a Minimum Spanning Tree. Discuss time complexity and when each algorithm is preferred.", used: false, usedIn: null },
  { id: "q408", unit: 4, marks: 10, difficulty: "Hard", co: "CO4", topic: "Shortest Paths", text: "Explain the Bellman-Ford algorithm for single-source shortest paths, including how it identifies negative weight cycles, and compare it with Dijkstra's algorithm.", used: false, usedIn: null },

  // Unit 5: Sorting, Searching & Hashing
  { id: "q501", unit: 5, marks: 2, difficulty: "Easy", co: "CO5", topic: "Sorting", text: "What is meant by a stable sorting algorithm? Give two examples.", used: false, usedIn: null },
  { id: "q502", unit: 5, marks: 2, difficulty: "Easy", co: "CO5", topic: "Hashing", text: "Define hash collision and list two collision resolution techniques.", used: false, usedIn: null },
  { id: "q503", unit: 5, marks: 2, difficulty: "Medium", co: "CO5", topic: "Searching", text: "Why does binary search require a sorted input array and what is its worst-case complexity?", used: false, usedIn: null },
  { id: "q504", unit: 5, marks: 5, difficulty: "Medium", co: "CO5", topic: "Quick Sort", text: "Explain the partitioning procedure in Quick Sort and discuss how pivot selection affects its worst-case time complexity.", used: false, usedIn: null },
  { id: "q505", unit: 5, marks: 5, difficulty: "Easy", co: "CO5", topic: "Merge Sort", text: "Describe the divide-and-conquer strategy used by Merge Sort and state its space complexity.", used: false, usedIn: null },
  { id: "q506", unit: 5, marks: 5, difficulty: "Hard", co: "CO5", topic: "Hashing", text: "Compare linear probing, quadratic probing, and double hashing in open addressing with respect to clustering.", used: false, usedIn: null },
  { id: "q507", unit: 5, marks: 10, difficulty: "Medium", co: "CO5", topic: "Sorting Analysis", text: "Analyze Insertion Sort, Merge Sort, Quick Sort, and Heap Sort in terms of best/average/worst time complexity, auxiliary space, and stability.", used: false, usedIn: null },
  { id: "q508", unit: 5, marks: 10, difficulty: "Hard", co: "CO5", topic: "Hash Table Design", text: "Explain load factor and rehashing in hash tables. Compare separate chaining with open addressing under high load factors with examples.", used: false, usedIn: null },
];
