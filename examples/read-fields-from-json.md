# Read fields from JSON

List the active users from a JSON file.

```sh
jq -r '.users[] | select(.active) | .name + " " + .city' users.json | sort
```

1. Goes through the users, keeps the active ones, and prints their name and city.
2. Puts the names in order.

## users.json

```text
{
  "users": [
    { "name": "Farah", "city": "Pune", "active": true },
    { "name": "Ben", "city": "Lagos", "active": false },
    { "name": "Asha", "city": "Mysuru", "active": true }
  ]
}
```

## Notes

The `|` signs inside the quotes belong to jq. They are not shell pipes, so this command has two steps.
