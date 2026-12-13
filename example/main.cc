#include <cstdio>

#include "base/files/file_path.h"
#include "base/json/json_reader.h"
#include "base/strings/string_number_conversions.h"
#include "base/values.h"

#if defined(CHECK_APPLE_SDK)
bool CheckAppleSDK();
#endif

int main() {
  auto config = base::JSONReader::ReadDict(R"({"count":42})",
                                           base::JSON_PARSE_RFC);
  if (!config || config->FindInt("count") != 42) {
    return 1;
  }

  const base::FilePath path =
      base::FilePath(FILE_PATH_LITERAL("logs")).Append(FILE_PATH_LITERAL("base.txt"));
  if (path.BaseName().value() != FILE_PATH_LITERAL("base.txt")) {
    return 2;
  }

#if defined(CHECK_APPLE_SDK)
  if (!CheckAppleSDK()) {
    return 4;
  }
#endif

  const auto count = base::NumberToString(*config->FindInt("count"));
  std::printf("Chromium base: count=%s\n", count.c_str());
  return count == "42" ? 0 : 3;
}
