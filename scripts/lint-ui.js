// Lint rules for the client: the parts of DESIGN.md that can be checked in the
// code, and the number placeholder.

const LOOK =
  /^!?-?((bg|border|divide|rounded|(inset-)?(shadow|ring)|outline|fill|stroke|opacity|font|leading|tracking|decoration|p[xytrbse]?|h|min-h)-|(border|rounded|shadow|ring|underline|line-through|uppercase|italic)!?$|text-(?!(left|right|center|start|end|wrap|nowrap|balance|pretty|ellipsis|clip)!?$))/;

const NAME = /^(name|title)$|(Name|Title)$/;

/** Every fixed string inside an expression, as in `cn("a", open && "b")`. */
function strings(node) {
  switch (node?.type) {
    case "Literal":
      return typeof node.value === "string" ? [node.value] : [];
    case "TemplateLiteral":
      return [
        ...node.quasis.map(({ value }) => value.cooked ?? ""),
        ...node.expressions.flatMap(strings),
      ];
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

const classNames = (attr) =>
  attr ? strings(attr.value).flatMap((value) => value.split(/\s+/)) : [];

/** "sm:hover:bg-red" sets the same thing as "bg-red". */
const withoutVariants = (name) =>
  name.replace(/^((\[[^\]]*\]|[^:[(]+(\[[^\]]*\])?(\/[\w-]+)?):)+/, "");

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
        const look = classNames(attr).filter((name) =>
          LOOK.test(withoutVariants(name)),
        );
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

/** Whether an expression can put a name on the page as it is. */
function isName(node) {
  switch (node.type) {
    case "Identifier":
      return NAME.test(node.name);
    case "MemberExpression":
      return !node.computed && NAME.test(node.property.name);
    case "ChainExpression":
    case "TSNonNullExpression":
      return isName(node.expression);
    case "LogicalExpression":
      return isName(node.right) || (node.operator !== "&&" && isName(node.left));
    case "ConditionalExpression":
      return isName(node.consequent) || isName(node.alternate);
    default:
      return false;
  }
}

const nameIn = (child) =>
  child.type === "JSXExpressionContainer" && isName(child.expression);

/** They share their line with what is around them. */
const INLINE = new Set(["span", "b", "strong", "em", "i", "small"]);

const nameInBdi = {
  create(context) {
    function check(node, inline) {
      // On a line of its own, only its own order matters.
      const alone = node.children.every((child) => nameIn(child) || isBlank(child));
      if (alone && !inline) return;
      for (const child of node.children.filter(nameIn)) {
        context.report({
          node: child,
          message: "Wrap a name inside a line in <bdi>, so Arabic can't reorder what's around it.",
        });
      }
    }
    return {
      JSXFragment: (node) => check(node, false),
      JSXElement(node) {
        const tag = node.openingElement.name.name;
        if (tag === "bdi" || attribute(node, "dir")) return;
        // Only read aloud, so there is no order to mix up.
        if (classNames(attribute(node, "className")).includes("sr-only")) return;
        check(node, INLINE.has(tag));
      },
    };
  },
};

// The same as NUMBER_PLACEHOLDER. A lint plugin is plain JavaScript and can't import it.
const PLACEHOLDER = "{sayı}";

const numberPlaceholder = {
  create(context) {
    const check = (node, text) => {
      if (!text?.includes(PLACEHOLDER)) return;
      context.report({
        node,
        message: `Use NUMBER_PLACEHOLDER from src/shared/number-question.ts instead of typing ${PLACEHOLDER}.`,
      });
    };
    return {
      Literal: (node) => typeof node.value === "string" && check(node, node.value),
      TemplateElement: (node) => check(node, node.value.cooked),
    };
  },
};

export default {
  meta: { name: "ui" },
  rules: {
    "wrapper-layout": wrapperLayout,
    "name-in-bdi": nameInBdi,
    "number-placeholder": numberPlaceholder,
  },
};
