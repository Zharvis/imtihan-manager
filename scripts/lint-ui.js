// Lint rules for the parts of DESIGN.md that can be checked in the code.

const LOOK =
  /^-?(bg|border|rounded|shadow|ring|outline|opacity|font|leading|tracking|decoration|p[xytrbse]?|h|min-h)-|^(border|rounded|shadow|underline|uppercase|italic)$|^text-(?!(left|right|center|start|end|wrap|nowrap|balance|pretty)$)/;

const NAME = /^(name|title)$|(Name|Title)$/;

/** Every fixed string inside an expression, as in `cn("a", open && "b")`. */
function strings(node) {
  switch (node?.type) {
    case "Literal":
      return typeof node.value === "string" ? [node.value] : [];
    case "TemplateLiteral":
      return node.quasis.map(({ value }) => value.cooked ?? "");
    case "JSXExpressionContainer":
      return strings(node.expression);
    case "ConditionalExpression":
      return [...strings(node.consequent), ...strings(node.alternate)];
    case "LogicalExpression":
      return [...strings(node.left), ...strings(node.right)];
    case "CallExpression":
      return node.arguments.flatMap(strings);
    default:
      return [];
  }
}

const attribute = (element, name) =>
  element.openingElement.attributes.find(
    (attr) => attr.type === "JSXAttribute" && attr.name.name === name,
  );

const wrapperLayout = {
  create(context) {
    const wrappers = new Set();
    return {
      ImportDeclaration(node) {
        if (!/\/ui\/(?!icons|styles|cn)[\w-]+\.tsx$/.test(node.source.value)) return;
        for (const { local } of node.specifiers) wrappers.add(local.name);
      },
      JSXElement(node) {
        if (!wrappers.has(node.openingElement.name.name)) return;
        const attr = attribute(node, "className");
        if (!attr) return;
        const look = strings(attr.value)
          .flatMap((value) => value.split(/\s+/))
          // "sm:hover:bg-red" sets the same thing as "bg-red".
          .filter((name) => LOOK.test(name.replace(/^(\[[^\]]*\]:|[^:[(]+(\[[^\]]*\])?:)+/, "")));
        if (look.length === 0) return;
        context.report({
          node: attr,
          message: `className on a ui wrapper is for layout, but this sets its look: ${look.join(" ")}. Add a variant to the wrapper.`,
        });
      },
    };
  },
};

const isBlank = (child) =>
  (child.type === "JSXText" && child.value.trim() === "") ||
  (child.type === "JSXExpressionContainer" &&
    strings(child).some((value) => value.trim() === ""));

const nameIn = (child) => {
  if (child.type !== "JSXExpressionContainer") return false;
  let { expression } = child;
  if (expression.type === "ChainExpression") ({ expression } = expression);
  return (
    expression.type === "MemberExpression" &&
    !expression.computed &&
    NAME.test(expression.property.name)
  );
};

const nameInBdi = {
  create(context) {
    return {
      JSXElement(node) {
        const tag = node.openingElement.name.name;
        if (tag === "bdi" || attribute(node, "dir")) return;
        // Only read aloud, so there is no order to mix up.
        const className = attribute(node, "className");
        if (className && strings(className.value).includes("sr-only")) return;

        const names = node.children.filter(nameIn);
        // On a line of its own, only its own order matters. A span shares its line.
        const alone = node.children.every((child) => nameIn(child) || isBlank(child));
        if (alone && tag !== "span") return;
        for (const child of names) {
          context.report({
            node: child,
            message: "Wrap a name inside a line in <bdi>, so Arabic can't reorder what's around it.",
          });
        }
      },
    };
  },
};

export default {
  meta: { name: "ui" },
  rules: { "wrapper-layout": wrapperLayout, "name-in-bdi": nameInBdi },
};
