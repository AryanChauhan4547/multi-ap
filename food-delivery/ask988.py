#!/usr/bin/env python3

import matplotlib.pyplot as plt

# Data for the bar chart
x = ["A", "B", "C", "D"]
y = [10, 30, 20, 15]

# Create the bar chart
plt.bar(x, y)

# Save the chart as a file (no display available in this environment)
plt.savefig("bar_graph.png")
print("Chart saved to bar_graph.png")